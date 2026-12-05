import { useState, type FormEvent } from 'react';

type Labels = {
  name: string;
  email: string;
  subject: string;
  subjects: Record<string, string>;
  message: string;
  consent: string;
  submit: string;
  sending: string;
  success: string;
  error: string;
  configMissing: string;
};

export default function ContactForm({ labels }: { labels: Labels }) {
  const endpoint = import.meta.env.PUBLIC_FORMSPREE_ID
    ? `https://formspree.io/f/${import.meta.env.PUBLIC_FORMSPREE_ID}`
    : import.meta.env.PUBLIC_CONTACT_FORM_ENDPOINT || '';

  const [status, setStatus] = useState<'idle' | 'sending' | 'success' | 'error' | 'missing'>(
    'idle',
  );

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!endpoint) {
      setStatus('missing');
      return;
    }

    const form = event.currentTarget;
    const data = new FormData(form);
    if (String(data.get('company') || '').trim()) {
      setStatus('success');
      form.reset();
      return;
    }

    setStatus('sending');
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        body: data,
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) throw new Error('fail');
      setStatus('success');
      form.reset();
    } catch {
      setStatus('error');
    }
  }

  return (
    <form className="contact-form" onSubmit={onSubmit} noValidate>
      <div className="form-honeypot" aria-hidden="true">
        <label>
          Company
          <input type="text" name="company" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      <label className="form-field">
        {labels.name}
        <input name="name" type="text" required autoComplete="name" />
      </label>
      <label className="form-field">
        {labels.email}
        <input name="email" type="email" required autoComplete="email" />
      </label>
      <label className="form-field">
        {labels.subject}
        <select name="subject" required defaultValue="consulting">
          {Object.entries(labels.subjects).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label className="form-field">
        {labels.message}
        <textarea name="message" required />
      </label>
      <label className="form-check">
        <input name="consent" type="checkbox" required />
        <span>{labels.consent}</span>
      </label>
      <button className="btn btn-primary" type="submit" disabled={status === 'sending'}>
        {status === 'sending' ? labels.sending : labels.submit}
      </button>

      {status === 'success' && <p className="form-status is-success">{labels.success}</p>}
      {status === 'error' && <p className="form-status is-error">{labels.error}</p>}
      {status === 'missing' && <p className="form-status is-error">{labels.configMissing}</p>}
    </form>
  );
}
