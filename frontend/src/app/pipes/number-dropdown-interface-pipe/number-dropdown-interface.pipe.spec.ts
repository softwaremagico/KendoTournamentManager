import {NumberDropdownInterfacePipe} from './number-dropdown-interface.pipe';

describe('NumberDropdownInterfacePipe', () => {
  let pipe: NumberDropdownInterfacePipe;
  const options = [
    {value: 1, label: 'One'},
    {value: 2, label: 'Two'}
  ];

  beforeEach(() => {
    pipe = new NumberDropdownInterfacePipe();
  });

  it('returns the matching option', () => {
    expect(pipe.transform(2, options)).toEqual(options[1]);
  });

  it('returns an empty option when the value is unknown', () => {
    expect(pipe.transform(3, options)).toEqual({value: 0, label: ''});
  });
});
