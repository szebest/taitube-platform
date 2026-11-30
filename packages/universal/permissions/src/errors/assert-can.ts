import { PermanentError } from '@kit/errors';
import { ErrorCodes } from '@vp/error-codes';
import type { UserContext } from '../types/index';

export interface AssertCanOptions {
  action: string;
  subject: string;
  user: UserContext | null;
  message?: string;
}

export function assertCan(allowed: boolean, options: AssertCanOptions): asserts allowed {
  if (!allowed) {
    const { action, subject, user, message } = options;

    if (!user) {
      throw new PermanentError(
        ErrorCodes.UNAUTHORIZED,
        message ?? `Authentication required to perform action '${action}' on '${subject}'`,
        {
          action,
          subject,
        }
      );
    }

    throw new PermanentError(
      ErrorCodes.FORBIDDEN,
      message ??
        `Forbidden: user '${user.id}' with role '${user.role ?? 'GUEST'}' cannot perform action '${action}' on '${subject}'`,
      {
        action,
        subject,
        userId: user.id,
        userRole: user.role ?? 'GUEST',
      }
    );
  }
}
