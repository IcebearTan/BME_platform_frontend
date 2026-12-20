<template>
  <span class="ar-entry"><span class="ar-ink">年度报告</span></span>
</template>

<style scoped>
.ar-entry {
  --ink: #076c69;
  --shine: #bf531b;
  --glint: #d89218;
  display: inline-flex;
  position: relative;
  font-weight: 750;
  line-height: 1.5;
  color: var(--ink);
}

/* 手机抽屉始终是白底，夜色只跟随桌面导航。 */
.el-menu-demo.theme-dark .ar-entry {
  --ink: #7be6d7;
  --shine: #ffbd6b;
  --glint: #fff1bb;
}

.ar-entry::after {
  content: '';
  position: absolute;
  right: -5px;
  top: -2px;
  width: 8px;
  height: 8px;
  background: var(--glint);
  clip-path: polygon(50% 0, 64% 35%, 100% 50%, 64% 65%, 50% 100%, 36% 65%, 0 50%, 36% 35%);
  pointer-events: none;
}

@supports (background-clip: text) or (-webkit-background-clip: text) {
  .ar-ink {
    background: linear-gradient(108deg, var(--ink) 8%, var(--shine) 35%, var(--glint) 41%, var(--shine) 46%, var(--ink) 60%, var(--shine) 98%) 0 0 / 240% 100%;
    background-clip: text;
    -webkit-background-clip: text;
    color: transparent;
  }
}

@media (prefers-reduced-motion: no-preference) {
  .ar-ink { animation: ar-shine 5.8s ease-in-out infinite; }
  .ar-entry::after { animation: ar-spark 5.8s ease-in-out infinite; }
}

@keyframes ar-shine {
  0%, 100% { background-position: 100% 0; }
  34%, 60% { background-position: 0 0; }
}
@keyframes ar-spark {
  0%, 12%, 54%, 100% { transform: scale(.8); }
  32% { transform: scale(1.25) rotate(90deg); }
}
@media (forced-colors: active) {
  .ar-ink { background: none; color: LinkText; }
  .ar-entry::after { display: none; }
}
</style>
