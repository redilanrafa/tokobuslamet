(function () {
  'use strict';

  const form = document.getElementById('loginForm');
  const errorBox = document.getElementById('loginError');
  const button = document.getElementById('loginButton');
  const buttonLabel = button.querySelector('.button-label');
  const passwordInput = document.getElementById('password');
  const toggle = document.getElementById('togglePassword');
  const csrfMeta = document.querySelector('meta[name="csrf-token"]');
  const csrf = csrfMeta ? csrfMeta.getAttribute('content') : '';

  function showError(message) {
    errorBox.textContent = message;
    errorBox.hidden = false;
  }

  function setBusy(busy) {
    button.disabled = busy;
    button.classList.toggle('is-loading', busy);
    buttonLabel.textContent = busy ? 'Memeriksa...' : 'Masuk';
  }

  if (toggle && passwordInput) {
    toggle.addEventListener('click', () => {
      const visible = passwordInput.type === 'text';
      passwordInput.type = visible ? 'password' : 'text';
      toggle.textContent = visible ? 'Lihat' : 'Sembunyikan';
      toggle.setAttribute('aria-label', visible ? 'Tampilkan password' : 'Sembunyikan password');
      toggle.setAttribute('aria-pressed', String(!visible));
      passwordInput.focus();
    });
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    errorBox.hidden = true;

    const username = form.username.value.trim();
    const password = form.password.value;

    if (!username || !password) {
      showError('Username dan password wajib diisi.');
      return;
    }
    if (!csrf) {
      showError('Token keamanan tidak ditemukan. Muat ulang halaman lalu coba lagi.');
      return;
    }

    setBusy(true);
    try {
      const response = await fetch('api.php?resource=login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': csrf
        },
        credentials: 'same-origin',
        cache: 'no-store',
        body: JSON.stringify({ username, password })
      });

      const json = await response.json().catch(() => null);
      if (!response.ok || !json || !json.success) {
        showError((json && json.data && json.data.message) || 'Gagal masuk. Periksa username dan password.');
        return;
      }

      window.location.replace('index.php');
    } catch (error) {
      showError('Tidak dapat terhubung ke server. Pastikan Apache dan MySQL aktif.');
    } finally {
      setBusy(false);
    }
  });
})();
