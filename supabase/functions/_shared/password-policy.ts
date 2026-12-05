export const MIN_NEW_PASSWORD_LENGTH = 8
export const MAX_NEW_PASSWORD_LENGTH = 128

export function validateNewPassword(password: unknown): boolean {
  if (typeof password !== "string") return false
  return password.length >= MIN_NEW_PASSWORD_LENGTH && password.length <= MAX_NEW_PASSWORD_LENGTH
}

export function newPasswordValidationMessage(): string {
  return `A senha deve ter entre ${MIN_NEW_PASSWORD_LENGTH} e ${MAX_NEW_PASSWORD_LENGTH} caracteres.`
}
