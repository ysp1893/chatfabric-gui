import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

import { AuthService } from '../../services/auth.service';
import { NotificationService } from '../../services/notification.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss',
})
export class LoginComponent {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly notificationService = inject(NotificationService);

  readonly isRegisterMode = signal(false);
  readonly isSubmitting = signal(false);
  readonly errorMessage = signal('');
  readonly showPassword = signal(false);
  readonly showConfirmPassword = signal(false);

  private readonly passwordMatchValidator = (group: any) => {
    const password = group.get('password')?.value;
    const confirmPassword = group.get('confirmPassword')?.value;
    return password === confirmPassword ? null : { passwordMismatch: true };
  };
  readonly loginForm = this.fb.nonNullable.group({
    username: ['', [Validators.required, Validators.minLength(3)]],
    password: ['', [Validators.required, Validators.minLength(8)]],
  });
  readonly registerForm = this.fb.nonNullable.group(
    {
      username: ['', [Validators.required, Validators.minLength(3)]],
      password: ['', [Validators.required, Validators.minLength(6), Validators.maxLength(100)]],
      confirmPassword: ['', [Validators.required]],
    },
    { validators: this.passwordMatchValidator },
  );

  toggleMode(): void {
    this.isRegisterMode.update((mode) => !mode);
    this.errorMessage.set('');
  }

  submit(): void {
    const form = this.isRegisterMode() ? this.registerForm : this.loginForm;

    if (form.invalid || this.isSubmitting()) {
      form.markAllAsTouched();
      return;
    }

    this.errorMessage.set('');
    this.isSubmitting.set(true);

    if (this.isRegisterMode()) {
      const { confirmPassword, ...registerPayload } = this.registerForm.getRawValue();
      this.authService
        .register(registerPayload)
        .pipe(finalize(() => this.isSubmitting.set(false)))
        .subscribe({
          next: () => {
            this.registerForm.reset();
            this.loginForm.reset();
            this.isRegisterMode.set(false);
            this.showPassword.set(false);
            this.showConfirmPassword.set(false);
          },
          error: (err) => this.handleError(err, 'Registration'),
        });
    } else {
      this.authService
        .login(this.loginForm.getRawValue())
        .pipe(finalize(() => this.isSubmitting.set(false)))
        .subscribe({
          next: async () => {
            await this.notificationService.requestPermission();
            void this.router.navigateByUrl('/chat');
          },
          error: (err) => this.handleError(err, 'Login'),
        });
    }
  }

  private handleError(err: any, action: string): void {
    if (err.error?.details && Array.isArray(err.error.details)) {
      this.errorMessage.set(err.error.details[0]);
    } else if (err.error?.message) {
      this.errorMessage.set(err.error.message);
    } else {
      this.errorMessage.set(`${action} failed. Please try again.`);
    }
  }

  togglePasswordVisibility(): void {
    this.showPassword.update((v) => !v);
  }

  toggleConfirmPasswordVisibility(): void {
    this.showConfirmPassword.update((v) => !v);
  }
}
