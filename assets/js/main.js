// Any <img> inside .media that fails to load turns into a labeled placeholder,
// so the site looks intentional before photos are added.
document.querySelectorAll('.media img').forEach(function (img) {
  function mark() {
    var box = img.closest('.media');
    box.classList.add('missing');
    if (!box.dataset.label) box.dataset.label = img.alt;
  }
  if (img.complete && img.naturalWidth === 0) mark();
  else img.addEventListener('error', mark);
});
document.querySelectorAll('[data-year]').forEach(function (el) {
  el.textContent = new Date().getFullYear();
});
