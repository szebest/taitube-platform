import { expectErr, expectOk } from '@kit/testing/result';
import { ErrorCodes } from '@vp/error-codes';
import { decideEmbedFormat } from '../embed-format.rule';

describe('@vp/domain-rules: decideEmbedFormat', () => {
  it('serves json', () => {
    expect(expectOk(decideEmbedFormat('json'))).toBe('json');
  });

  it.each(['xml', 'yaml', ''])('answers %j with the spec 501 failure', (format) => {
    expect(expectErr(decideEmbedFormat(format))).toMatchObject({
      code: ErrorCodes.OEMBED_FORMAT_UNSUPPORTED,
      format,
    });
  });
});
