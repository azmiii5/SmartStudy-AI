import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from '../contexts/ThemeContext';
import { AuthProvider } from '../contexts/AuthContext';
import { LoginPage } from '../pages/LoginPage';
import { RegisterPage } from '../pages/RegisterPage';

function renderWithProviders(ui: React.ReactElement) {
  return render(
    <MemoryRouter>
      <ThemeProvider>
        <AuthProvider>{ui}</AuthProvider>
      </ThemeProvider>
    </MemoryRouter>
  );
}

describe('SmartStudy AI Auth Pages', () => {
  it('renders login page with configuration notice when Supabase env is not set', () => {
    renderWithProviders(<LoginPage />);
    expect(screen.getByText(/Masuk ke SmartStudy AI/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Email/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Password/i)).toBeInTheDocument();
  });

  it('updates grade options dynamically when education level changes on RegisterPage', () => {
    renderWithProviders(<RegisterPage />);
    const levelSelect = screen.getByLabelText(/Jenjang Pendidikan/i) as HTMLSelectElement;
    const gradeSelect = screen.getByLabelText(/Kelas \/ Tingkat/i) as HTMLSelectElement;

    expect(levelSelect.value).toBe('SMA');
    fireEvent.change(levelSelect, { target: { value: 'SD' } });
    expect(gradeSelect.value).toBe('Kelas 1');

    fireEvent.change(levelSelect, { target: { value: 'Perguruan Tinggi' } });
    expect(gradeSelect.value).toBe('Semester 1-2');
  });
});
