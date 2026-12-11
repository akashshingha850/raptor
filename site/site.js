// Site-wide behaviour: forwarding old one-page links, the light/dark switch, and videos that play
// only while they are on screen.

// The site used to be one page. Links into it (…/raptor/#model) go to the page the section moved to.
(function () {
  var moved = { mission: 'mission.html', airframe: 'airframe.html', model: 'airframe.html#model',
    'gps-denied': 'navigation.html', twin: 'twin.html', projects: 'projects.html',
    status: 'status.html', docs: 'status.html#docs' };
  var page = location.pathname.split('/').pop(), to = moved[location.hash.slice(1)];
  if ((page === '' || page === 'index.html') && to) location.replace(to);
})();

(function () {
  var root = document.documentElement;
  var dark = matchMedia('(prefers-color-scheme: dark)');
  var btn = document.getElementById('theme-btn');

  // The theme follows the system until the visitor picks one; the pick is kept in localStorage
  // and applied by the inline script in <head> before the page paints.
  function current() { return root.dataset.theme || (dark.matches ? 'dark' : 'light'); }
  function label() {
    var text = 'Switch to ' + (current() === 'dark' ? 'light' : 'dark') + ' theme';
    btn.setAttribute('aria-label', text);
    btn.title = text;
  }
  if (btn) {
    btn.hidden = false;
    label();
    btn.addEventListener('click', function () {
      var next = current() === 'dark' ? 'light' : 'dark';
      root.dataset.theme = next;
      try { localStorage.setItem('theme', next); } catch (e) {}
      label();
    });
    if (dark.addEventListener) dark.addEventListener('change', label);
  }

  // <video data-autoplay> plays muted while at least a third of it is on screen and pauses when it leaves.
  // A visitor who asks for reduced motion gets the poster and the controls instead. A video the visitor
  // paused stays paused.
  var videos = document.querySelectorAll('video[data-autoplay]');
  if (!videos.length || !('IntersectionObserver' in window) ||
      matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      var v = e.target;
      if (e.isIntersecting && !v.dataset.userPaused) {
        var p = v.play();
        if (p && p.catch) p.catch(function () {});
      } else if (!e.isIntersecting && !v.paused) {
        v.dataset.autoPaused = '1';
        v.pause();
      }
    });
  }, { threshold: 0.35 });
  videos.forEach(function (v) {
    v.muted = true;
    v.addEventListener('pause', function () {
      if (v.dataset.autoPaused) delete v.dataset.autoPaused;
      else v.dataset.userPaused = '1';
    });
    v.addEventListener('play', function () { delete v.dataset.userPaused; });
    io.observe(v);
  });
})();
