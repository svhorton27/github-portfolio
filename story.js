(() => {
  const labels = document.querySelectorAll('.section-kicker[data-type]');
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;
  const observer = new IntersectionObserver(entries => {
    entries.forEach(({target,isIntersecting}) => {
      if (!isIntersecting) return;
      observer.unobserve(target);
      const word = target.dataset.type;
      let i = 0;
      target.textContent = '';
      const timer = setInterval(() => {
        target.textContent = word.slice(0, ++i);
        if (i >= word.length) clearInterval(timer);
      }, 95);
    });
  }, {threshold:0.5});
  labels.forEach(el => observer.observe(el));
})();
