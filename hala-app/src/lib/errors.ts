/** שגיאה שהטקסט שלה מיועד להצגה למשתמש. */
export class AppError extends Error {}

export class NotFound extends AppError {
  constructor(message = "הפריט לא נמצא או שאין הרשאה לצפות בו") {
    super(message);
  }
}
