import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AuthProvider } from '../../context/AuthContext';
import { LoginPage } from './LoginPage';
import { SignupPage } from './SignupPage';
import { App } from '../../App';

describe('Authentication UI & Protected Routes', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('validates login form and toggles password visibility', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ detail: 'Not authenticated' }), { status: 401 })
    );

    render(
      <AuthProvider>
        <LoginPage onSwitchToSignup={vi.fn()} onSwitchToForgot={vi.fn()} />
      </AuthProvider>
    );

    const pwInput = screen.getByLabelText('Password') as HTMLInputElement;
    expect(pwInput.type).toBe('password');

    fireEvent.click(screen.getByLabelText('Show password'));
    expect(pwInput.type).toBe('text');

    fireEvent.click(screen.getByRole('button', { name: /Sign in/i }));
    expect(await screen.findByText(/Please enter a valid email address/i)).toBeTruthy();
  });

  it('validates signup form, shows password strength, and requires terms', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ detail: 'Not authenticated' }), { status: 401 })
    );

    render(
      <AuthProvider>
        <SignupPage onSwitchToLogin={vi.fn()} />
      </AuthProvider>
    );

    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Alex SRE' } });
    fireEvent.change(screen.getByLabelText('Work email'), { target: { value: 'alex@company.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'StrongPass1!' } });
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'StrongPass1!' } });

    expect(screen.getByText(/Password strength: Strong/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Create account/i }));
    expect(await screen.findByText(/You must accept the Terms/i)).toBeTruthy();
  });

  it('shows public landing page to unauthenticated users and navigates to login', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ detail: 'Not authenticated' }), { status: 401 })
    );

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Detect. Investigate. Secure. Resolve.')).toBeTruthy();
    });
    expect(screen.queryByText('Total Logs Processed')).toBeNull();

    fireEvent.click(screen.getAllByRole('button', { name: /^Login$/i })[0]);
    expect(await screen.findByText('Sign in to your workspace')).toBeTruthy();
  });
});
