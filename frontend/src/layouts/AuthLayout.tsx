import { Outlet, useMatch } from 'react-router-dom';
import { MessagesSquare } from 'lucide-react';
import { ThemeToggle } from '../components/shared/ThemeToggle';

export const AuthLayout = () => {
  const isRegister = Boolean(useMatch('/register'));

  return (
    <div className={`cove-auth flex min-h-dvh w-full flex-col px-5 selection:bg-primary selection:text-primary-foreground sm:px-8 ${isRegister ? 'cove-auth-register' : ''}`}>
      <header className={`mx-auto flex w-full max-w-5xl items-center justify-between ${isRegister ? 'py-2 sm:py-3' : 'py-5 sm:py-7'}`}>
        <div className="flex items-center gap-2.5 text-sm font-semibold">
          <span className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground">
            <MessagesSquare className="size-4" aria-hidden="true" />
          </span>
          Cove
        </div>
        <ThemeToggle />
      </header>
      <main className={`flex flex-1 items-center justify-center ${isRegister ? 'py-2' : 'py-8'}`}>
        <Outlet />
      </main>
      <footer className={`mx-auto w-full max-w-5xl text-xs text-muted-foreground ${isRegister ? 'py-2 sm:py-3' : 'py-5 sm:py-7'}`}>
        © {new Date().getFullYear()} Cove
      </footer>
    </div>
  );
};
