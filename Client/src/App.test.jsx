import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import App from './App';
import ForgotPassword from './Component/ForgotPassword';
import ResetPassword from './Component/ResetPassword';
import * as api from './api';

vi.mock('./api', async () => {
  const actual = await vi.importActual('./api');
  return {
    ...actual,
    checkAuth: vi.fn(),
    fetchDashboardData: vi.fn(),
    forgotPassword: vi.fn(),
    resetPassword: vi.fn(),
  };
});

describe('App Routing, Public Pages & Auth UX', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders homepage navigation, valid /features link, and no broken icon4-6 images when unauthenticated', async () => {
    api.checkAuth.mockRejectedValueOnce(new Error('Unauthorized'));

    const { container } = render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/We are now in Beta!/i)).toBeInTheDocument();
    });
    expect(screen.getAllByText(/Log In/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Sign Up/i).length).toBeGreaterThan(0);

    const exploreLink = screen.getByRole('link', { name: /Explore Features/i });
    expect(exploreLink).toHaveAttribute('href', '/features');

    const imgs = Array.from(container.querySelectorAll('img')).map((img) =>
      img.getAttribute('src')
    );
    expect(imgs.some((src) => /icon[456]\.png/i.test(src || ''))).toBe(false);
  });

  it('redirects authenticated users away from /login to /dashboard', async () => {
    api.checkAuth.mockResolvedValueOnce({ status: 200 });
    api.fetchDashboardData.mockResolvedValueOnce({
      status: 200,
      data: { userId: 'u1', name: 'Hero', role: 'user', level: 1, XP: 0, coins: 0 },
    });

    render(
      <MemoryRouter initialEntries={['/login']}>
        <App />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: /Sign In/i })).not.toBeInTheDocument();
    });
  });

  it('submits ForgotPassword and ResetPassword forms via API', async () => {
    api.forgotPassword.mockResolvedValueOnce({ data: { data: 'Password reset email sent' } });
    api.resetPassword.mockResolvedValueOnce({ data: { message: 'Password reset successful' } });

    const { unmount } = render(
      <MemoryRouter>
        <ForgotPassword />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText(/Email/i), { target: { value: 'hero@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: /Send Reset Link/i }));

    await waitFor(() => {
      expect(api.forgotPassword).toHaveBeenCalledWith('hero@example.com');
    });

    unmount();

    render(
      <MemoryRouter initialEntries={['/reset-password/test-token']}>
        <ResetPassword />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText(/^New Password$/i), {
      target: { value: 'NewSecret123' },
    });
    fireEvent.change(screen.getByLabelText(/Confirm Password/i), {
      target: { value: 'NewSecret123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Reset Password/i }));

    await waitFor(() => {
      expect(api.resetPassword).toHaveBeenCalledWith(undefined, 'NewSecret123');
    });
  });
});
