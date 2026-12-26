const dialog = document.querySelector('dialog');
const form = document.getElementById('family-login');
const password = document.getElementById('family-password');
const toggle = document.getElementById('toggle-password');
const submit = form.querySelector('[type="submit"]');
const error = document.getElementById('login-error');

if (typeof dialog.showModal === 'function') {
  dialog.close();
  dialog.showModal();
}
dialog.addEventListener('cancel', event => event.preventDefault());

toggle.addEventListener('click', () => {
  const reveal = password.type === 'password';
  password.type = reveal ? 'text' : 'password';
  toggle.textContent = reveal ? '隐藏' : '显示';
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (submit.disabled) return;
  submit.disabled = true;
  submit.textContent = '正在登岛…';
  error.hidden = true;
  try {
    const response = await fetch('/api/login', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({password: password.value})
    });
    if (response.ok) {
      window.location.replace('/');
      return;
    }
    error.textContent = response.status === 401
      ? '家庭密码不对，请再试一次。'
      : '暂时进不去小岛，请稍后再试。';
    if (response.status === 401) { password.focus(); password.select(); }
  } catch {
    error.textContent = '连接中断了，请再试一次。';
  }
  error.hidden = false;
  submit.disabled = false;
  submit.textContent = '登岛';
});
