import {DropdownInterfacePipe} from './dropdown-interface.pipe';

describe('DropdownInterfacePipe', () => {
  let pipe: DropdownInterfacePipe;
  const options = [
    {value: 'a', label: 'Option A'},
    {value: 'b', label: 'Option B'}
  ];

  beforeEach(() => {
    pipe = new DropdownInterfacePipe();
  });

  it('returns the matching option', () => {
    expect(pipe.transform('b', options)).toEqual(options[1]);
  });

  it('falls back to the first option when the value is unknown', () => {
    expect(pipe.transform('unknown', options)).toEqual(options[0]);
  });

  it('falls back to the first option when there is no value', () => {
    expect(pipe.transform(undefined, options)).toEqual(options[0]);
  });

  it('returns an empty option when there are no options', () => {
    expect(pipe.transform('a', [])).toEqual({value: '', label: ''});
  });
});
