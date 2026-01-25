export const AUTH_BASE = 'http://localhost:3000';
export const METADATA_BASE = 'http://localhost:4000';

window.logout = function() {
  window.location.href = AUTH_BASE + '/logout';
};


export async function loadUser() {
  const res = await fetch(AUTH_BASE + '/profile', { credentials: 'include' });
  if (!res.ok) window.location.href = '/';
  const data = await res.json();
  document.getElementById('displayName').textContent = data.user.username;
}

export async function loadLayout(activePage, contentHtml) {
  const layout = await fetch('partials/layout.html').then(r => r.text());
  document.body.innerHTML = DOMPurify.sanitize(layout);

  document.querySelectorAll('.sidebar-item').forEach(item => {
    if (item.dataset.link === activePage) item.classList.add('active');
    if (item.dataset.link) {
      item.onclick = () => location.href = item.dataset.link;
    }
  });

  document.getElementById('page-content').innerHTML = contentHtml;
  await loadUser();
}