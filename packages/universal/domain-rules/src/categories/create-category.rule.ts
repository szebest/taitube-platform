import { type Result, andThen, err, ok } from '@kit/result';
import type { Category } from '@vp/domain';
import {
  type CategoryFormFailure,
  type CategoryFormInput,
  validateCategoryForm,
} from '@vp/input-rules';
import { type UserContext, canManageCategory } from '@vp/permission-rules';
import { type AuthorizationFailure, authorize } from '../authorize';
import { type CategorySlugConflict, categorySlugConflict } from './failures';

export interface CreateCategoryInput {
  readonly actor: UserContext | null;
  readonly form: CategoryFormInput;
  /** The category already holding the slug, as a repository read found it. */
  readonly slugHeldBy: Category | null;
}

export type CreateCategoryFailure =
  | AuthorizationFailure
  | CategorySlugConflict
  | CategoryFormFailure;

export function decideCategoryCreate(
  input: CreateCategoryInput
): Result<CategoryFormInput, CreateCategoryFailure> {
  return andThen(
    authorize(input.actor, canManageCategory({ user: input.actor }), {
      action: 'create',
      subject: 'Category',
    }),
    () =>
      andThen(validateCategoryForm(input.form), (form) =>
        input.slugHeldBy ? err(categorySlugConflict(form.slug)) : ok(form)
      )
  );
}
