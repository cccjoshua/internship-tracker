/* If a script file did not load (the local server restarting after an update, a dropped connection), parts of the page
   silently stop working. Say so, with one way out. */
window.addEventListener('load', function () {
  var missing = ['IATCore', 'IAT', 'IATStudio'].filter(function (k) { return !window[k]; });
  if (!missing.length) return;
  var b = document.createElement('div');
  b.className = 'load-fail'; b.setAttribute('role', 'alert');
  b.innerHTML = 'Part of the page did not load (the local server may have been restarting). <button type="button">Reload</button>';
  b.querySelector('button').onclick = function () { location.reload(); };
  document.body.prepend(b);
});
