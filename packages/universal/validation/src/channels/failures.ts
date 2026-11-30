import { type InputFailure } from '@kit/errors';
import { ErrorCodes } from '@vp/error-codes';
import type { LengthBounds } from '../failures';
import { type InvalidField, invalidField } from '../field-failures';

export type InvalidHandleFormat = InputFailure<
  typeof ErrorCodes.INVALID_HANDLE_FORMAT,
  { handle: string; minLength: number; maxLength: number; reserved: boolean }
>;

export function invalidHandleFormat(
  handle: string,
  bounds: LengthBounds,
  reserved = false
): InvalidHandleFormat {
  return {
    code: ErrorCodes.INVALID_HANDLE_FORMAT,
    message: reserved
      ? `Handle "${handle}" is reserved`
      : `Invalid handle format: must be ${bounds.minLength}-${bounds.maxLength} characters matching ^[a-zA-Z0-9_.-]+$`,
    field: 'handle',
    handle,
    minLength: bounds.minLength,
    maxLength: bounds.maxLength,
    reserved,
  };
}

export interface ChannelLinkLimits {
  readonly maxLinks: number;
  readonly maxLabelLength: number;
  readonly maxUrlLength: number;
}

export type InvalidChannelLinks = InvalidField<ChannelLinkLimits>;

export function invalidChannelLinks(limits: ChannelLinkLimits): InvalidChannelLinks {
  return invalidField(
    'links',
    `At most ${limits.maxLinks} links, each with a label of 1 to ${limits.maxLabelLength} characters and an https URL of up to ${limits.maxUrlLength} characters`,
    limits
  );
}

export type ImageTooSmall = InputFailure<
  typeof ErrorCodes.IMAGE_TOO_SMALL,
  { width: number; height: number; minWidth: number; minHeight: number }
>;

export function imageTooSmall(
  size: { width: number; height: number },
  min: { minWidth: number; minHeight: number }
): ImageTooSmall {
  return {
    code: ErrorCodes.IMAGE_TOO_SMALL,
    message: `The image is ${size.width} x ${size.height}; it must be at least ${min.minWidth} x ${min.minHeight}`,
    field: 'file',
    ...size,
    ...min,
  };
}
