document.getElementById('contact-form')?.addEventListener('submit', function(event) {
  event.preventDefault();
  document.getElementById('contact-status').textContent = 'Preview only: no message was sent. Delivery will be enabled when the contact service is configured.';
});
