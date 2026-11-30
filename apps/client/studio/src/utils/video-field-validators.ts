import { validateWith } from '@kit/forms';
import { ok } from '@kit/result';
import { ALLOWED_CONTENT_TYPES, validateContentType, validateVideoMetadata } from '@vp/input-rules';

export const VIDEO_FILE_ACCEPT = {
  'video/mp4': ['.mp4'],
  'video/webm': ['.webm'],
  'video/quicktime': ['.mov'],
  'video/x-matroska': ['.mkv'],
} satisfies Record<(typeof ALLOWED_CONTENT_TYPES)[number], string[]>;

export const validateVideoTitle = validateWith((title: string) => validateVideoMetadata({ title }));

export const videoTitleValidators = { onMount: validateVideoTitle, onChange: validateVideoTitle };

export const validateVideoDescription = validateWith((description: string) =>
  validateVideoMetadata({ description })
);

export const validateVideoFile = validateWith(([file]: File[]) =>
  file ? validateContentType(file.type, ALLOWED_CONTENT_TYPES) : ok(file)
);

export const validateVideoTags = validateWith((tags: string[]) => validateVideoMetadata({ tags }));
