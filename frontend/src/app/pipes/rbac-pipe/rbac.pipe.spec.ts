import {RbacPipe} from './rbac.pipe';
import {RbacActivity} from '../../services/rbac/rbac.activity';

describe('RbacPipe', () => {
  let pipe: RbacPipe;

  beforeEach(() => {
    pipe = new RbacPipe();
  });

  it('returns true when the activity is allowed', () => {
    expect(pipe.transform(RbacActivity.READ_ALL_CLUBS, [RbacActivity.READ_ALL_CLUBS])).toBeTrue();
  });

  it('returns false when the activity is not allowed', () => {
    expect(pipe.transform(RbacActivity.READ_ALL_CLUBS, [RbacActivity.READ_ALL_TOURNAMENTS])).toBeFalse();
  });

  it('returns false when the activity is missing', () => {
    expect(pipe.transform(undefined, [RbacActivity.READ_ALL_CLUBS])).toBeFalse();
  });

  it('returns false when the allowed activities are missing', () => {
    expect(pipe.transform(RbacActivity.READ_ALL_CLUBS, undefined as unknown as RbacActivity[])).toBeFalse();
  });
});
