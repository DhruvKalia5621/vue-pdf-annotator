// src/composables/usePdfDocument.js
// ---------------------------------------------------------------------------
// A "composable" is a function that packages reactive state + logic so any
// component can reuse it. This one owns the LIFE-CYCLE of a PDF document:
//
//   load(source) -> start loading -> success (store doc) or failure (store error)
//             -> cleanup (destroy) when replaced or when the owner is disposed
//
// PASSWORD-PROTECTED PDFs: the load PAUSES (it is not a failure):
//
//   load -> PDF.js asks for a password -> passwordPrompt = 'required'
//        -> submitPassword(pw)  -> right: the load goes on (no new download)
//                               -> wrong: passwordPrompt = 'incorrect', ask again
//        -> cancelPassword()    -> the load stops, errorMessage explains why,
//                                  passwordCancelled = true (the owner may load it again to ask again)
//
// It does not watch anything itself: the owner (the core instance, see
// src/core/createPdfAnnotator.js) decides WHEN to load. Cleanup uses
// onScopeDispose, so it works inside a component AND inside a plain
// effectScope (the headless API, where there is no component at all).
// ---------------------------------------------------------------------------
import { ref, shallowRef, onScopeDispose } from 'vue'
import { loadPdf, describeLoadError, PASSWORD_MESSAGES } from '../pdf/pdfLoader.js'

/** Shown after cancelPassword(): the PDF stays closed. */
const CANCELLED_MESSAGE = 'This PDF is password protected and was not opened.'

/**
 * @param {object} [options]
 * @param {(info: { src: string }) => void} [options.onLoading] - Called when a load starts.
 * @param {() => void} [options.onOpening] - Called when a PDF has opened, just BEFORE pdfDocument is set
 *        (nothing can have drawn it yet): the moment to change what belongs to the previous one.
 * @param {(info: { totalPages: number }) => void} [options.onLoaded] - Called after a successful load.
 * @param {(info: { code: string, message: string, error: unknown, status?: number }) => void} [options.onError]
 *        Called after a failed load (see describeLoadError in src/pdf/pdfLoader.js for the codes),
 *        and when a password is needed ('password-required' / 'password-incorrect'; the load waits).
 */
export function usePdfDocument({ onLoading, onOpening, onLoaded, onError } = {}) {
  // WHY shallowRef and not ref? The PDF.js document is a complex object with
  // private fields. Vue's deep `ref` would wrap it in a Proxy, which can break
  // PDF.js. shallowRef only tracks `.value` being replaced, and leaves the
  // object itself untouched.
  const pdfDocument = shallowRef(null)

  const totalPages = ref(0)
  const isLoading = ref(false)
  const errorMessage = ref('')
  /** null, or why the load waits for a password: 'required' | 'incorrect'. */
  const passwordPrompt = ref(null)
  /** true after cancelPassword(), until the next load: the PDF can be asked for again. */
  const passwordCancelled = ref(false)

  // Handle of the load currently in progress / finished ({ destroy }).
  let activeLoader = null

  // Each load gets a number. If a slower, OLDER load finishes after a newer one
  // started, its number no longer matches and we ignore its result.
  let loadCounter = 0

  // While a password is asked: PDF.js's function to continue the load with one.
  let continueWithPassword = null
  // The promise returned by the last submitPassword(): settled with the outcome.
  let settleSubmit = null

  /** Tell the waiting submitPassword() how it went (true = the PDF opened). */
  function settle(opened) {
    const done = settleSubmit
    settleSubmit = null
    done?.(opened)
  }

  /** Forget a pending password question (the load it belonged to is over). */
  function clearPasswordPrompt() {
    continueWithPassword = null
    passwordPrompt.value = null
    settle(false)
  }

  /** Throw away the current document and free its memory/worker. */
  async function release() {
    clearPasswordPrompt()
    pdfDocument.value = null
    totalPages.value = 0
    if (activeLoader) {
      const loader = activeLoader
      activeLoader = null
      await loader.destroy()
    }
  }

  /**
   * Load a PDF, updating state as we go.
   *
   * @param {{ kind: string, label: string, getParams: () => Promise<object|null> }} source
   *        From normalizeSource() (src/pdf/pdfSource.js). kind 'none' = unload and show nothing.
   * @param {object} [options]
   * @param {string} [options.workerSrc] - Custom PDF.js worker URL.
   * @param {string} [options.password] - Tried first if the PDF is protected.
   * @param {boolean} [options.loadOnDemand] - A URL: download only the parts needed (see pdfLoader.js).
   * @returns {Promise<boolean>} true if this document is now open; false if it
   *          failed, there was nothing to open, it was cancelled, or a newer load replaced it.
   *          (While a password is asked, it is still pending.)
   */
  async function load(source, { workerSrc, password, loadOnDemand } = {}) {
    const myLoadId = ++loadCounter

    await release() // clean up the previous document first
    if (myLoadId !== loadCounter) return false // a newer load started meanwhile
    errorMessage.value = ''
    passwordCancelled.value = false

    // Nothing to load (empty src): just stay in the empty state.
    if (!source || source.kind === 'none') {
      isLoading.value = false
      return false
    }

    isLoading.value = true
    onLoading?.({ src: source.label })

    /** PDF.js needs a password (or the last one was wrong): pause and ask. */
    function askForPassword(update, reason) {
      if (myLoadId !== loadCounter) return
      continueWithPassword = update
      passwordPrompt.value = reason
      isLoading.value = false // nothing is loading: we wait for the person
      settle(false) // the password just submitted (if any) was wrong
      onError?.({ code: `password-${reason}`, message: PASSWORD_MESSAGES[reason], error: null })
    }

    try {
      // A File is read here (bytes are copied here), so the load can still be cancelled.
      const params = await source.getParams()
      if (myLoadId !== loadCounter) return false

      const loader = loadPdf(params, { workerSrc, password, loadOnDemand, onPassword: askForPassword })
      activeLoader = loader
      const doc = await loader.promise

      // A newer load started while we waited: this result is outdated.
      if (myLoadId !== loadCounter) return false

      onOpening?.()
      if (myLoadId !== loadCounter) return false // a listener started another load, or destroyed the owner

      pdfDocument.value = doc
      totalPages.value = doc.numPages
      onLoaded?.({ totalPages: doc.numPages })
      settle(true)
      return true
    } catch (error) {
      if (myLoadId !== loadCounter) return false // cancelled on purpose, not a real error
      const { code, message, status } = describeLoadError(error)
      errorMessage.value = message
      settle(false)
      onError?.({ code, message, error, ...(status ? { status } : {}) })
      return false
    } finally {
      if (myLoadId === loadCounter) isLoading.value = false
    }
  }

  /**
   * Continue a load that waits for a password.
   * @param {string} password
   * @returns {Promise<boolean>} true when the PDF opened; false when the password
   *          was wrong (passwordPrompt becomes 'incorrect'), the load stopped, or
   *          no password was being asked.
   */
  function submitPassword(password) {
    if (!continueWithPassword) return Promise.resolve(false)
    const update = continueWithPassword
    continueWithPassword = null
    passwordPrompt.value = null
    isLoading.value = true
    settle(false) // an earlier, unanswered submit
    const outcome = new Promise((resolve) => (settleSubmit = resolve))
    update(String(password))
    return outcome
  }

  /**
   * Stop a load that waits for a password. The PDF stays closed and
   * errorMessage says why.
   * @returns {boolean} false when no password was being asked.
   */
  function cancelPassword() {
    if (!continueWithPassword) return false
    loadCounter++ // the paused load is over: ignore whatever it does next
    clearPasswordPrompt()
    isLoading.value = false
    errorMessage.value = CANCELLED_MESSAGE
    passwordCancelled.value = true
    const loader = activeLoader
    activeLoader = null
    loader?.destroy()
    return true
  }

  /**
   * Show an error without loading anything (the source itself was unusable).
   * Any open document is closed first, like a failed load.
   */
  async function fail(message, error, code) {
    const myLoadId = ++loadCounter
    await release()
    if (myLoadId !== loadCounter) return false
    isLoading.value = false
    errorMessage.value = message
    passwordCancelled.value = false
    onError?.({ code, message, error })
    return false
  }

  // When the owner is disposed: invalidate pending loads and free everything.
  onScopeDispose(() => {
    loadCounter++
    release()
  })

  return { pdfDocument, totalPages, isLoading, errorMessage, passwordPrompt, passwordCancelled, load, fail, submitPassword, cancelPassword }
}
