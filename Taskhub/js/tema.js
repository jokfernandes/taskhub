/* Taskhub: aplica o tema antes de pintar, para não piscar. Fica fora do index.html para o _headers poder bloquear scripts embutidos. */
(function () {
  var t = null;
  try { t = localStorage.getItem('taskhub:theme'); } catch (e) {}
  if (!t) t = window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  document.documentElement.dataset.theme = t;
  try { var s = localStorage.getItem('taskhub:skin'); if (s) document.documentElement.dataset.skin = s; } catch (e) {}
  try { var a2 = localStorage.getItem('taskhub:accent2'); if (a2) document.documentElement.dataset.accent2 = a2; } catch (e) {}
  try { if (localStorage.getItem('taskhub:motion') === 'off') document.documentElement.dataset.motion = 'off'; } catch (e) {}
})();
