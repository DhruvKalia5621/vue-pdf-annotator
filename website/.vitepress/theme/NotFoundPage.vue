<!--
  The page for an address with no page (404), in place of VitePress's own: it is the page's main
  area (<main>), and its link is named by its words.
-->
<script setup>
import { withBase } from 'vitepress'
</script>

<template>
  <main class="not-found">
    <h1><span class="code">404</span> <span class="title">Page not found</span></h1>
    <p class="say">There is no page at this address. The link may be old, or the address may have a typo.</p>
    <a class="link" :href="withBase('/')">Go to the home page</a>
  </main>
</template>

<style scoped>
.not-found {
  padding: 64px 24px 96px;
  text-align: center;
}
@media (min-width: 768px) {
  .not-found { padding: 96px 32px 168px; }
}
h1 { margin: 0; }
.code {
  display: block;
  line-height: 64px;
  font-size: 64px;
  font-weight: 600;
}
.title {
  display: block;
  margin-top: 12px;
  line-height: 28px;
  font-size: 20px;
  font-weight: 700;
}
.say {
  margin: 16px auto 0;
  max-width: 320px;
  font-size: 14px;
  color: var(--vp-c-text-2);
}
.link {
  display: inline-block;
  margin-top: 24px;
  border: 1px solid var(--vp-c-brand-1);
  border-radius: 16px;
  padding: 3px 16px;
  font-size: 14px;
  font-weight: 500;
  color: var(--vp-c-brand-1);
  text-decoration: none;
}
.link:hover {
  border-color: var(--vp-c-brand-2);
  color: var(--vp-c-brand-2);
}
</style>
