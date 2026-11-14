import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Navbar } from './Navbar';
import type { HealthStatus } from '../types';

describe('Navbar Component', () => {
  it('renders application title and MVP badge', () => {
    render(
      <Navbar
        health={null}
        isConnected={false}
        onRefresh={vi.fn()}
        onOpenResetModal={vi.fn()}
        loading={false}
      />
    );
    expect(screen.getByText('AI DevOps Agent')).toBeDefined();
    expect(screen.getByText('MVP')).toBeDefined();
    expect(screen.getByText('Offline')).toBeDefined();
  });

  it('renders connected state when backend health check succeeds', () => {
    const mockHealth: HealthStatus = {
      status: 'healthy',
      app_name: 'AI DevOps Agent',
      version: '0.5.0',
      environment: 'development',
      llm_provider: 'none',
      max_upload_size_mb: 10,
    };

    render(
      <Navbar
        health={mockHealth}
        isConnected={true}
        onRefresh={vi.fn()}
        onOpenResetModal={vi.fn()}
        loading={false}
      />
    );
    expect(screen.getByText('Connected')).toBeDefined();
    expect(screen.getByText('Rule-Based (Offline)')).toBeDefined();
  });

  it('triggers onRefresh when refresh button is clicked', () => {
    const handleRefresh = vi.fn();
    render(
      <Navbar
        health={null}
        isConnected={true}
        onRefresh={handleRefresh}
        onOpenResetModal={vi.fn()}
        loading={false}
      />
    );
    const refreshBtn = screen.getByTitle('Refresh dashboard metrics & incidents');
    fireEvent.click(refreshBtn);
    expect(handleRefresh).toHaveBeenCalledTimes(1);
  });
});
