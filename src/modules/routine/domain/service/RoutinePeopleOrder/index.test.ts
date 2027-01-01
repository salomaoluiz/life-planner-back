import { orderPeople } from './index';

describe('RoutinePeopleOrder', () => {
  it('SHOULD put the viewer first AND the others alphabetically, ignoring accents AND case', () => {
    const people = [
      { name: 'Zé', userId: 'z' },
      { name: 'árvore', userId: 'a' },
      { name: 'Me', userId: 'me' },
      { name: 'Bia', userId: 'b' },
    ];

    expect(orderPeople('me', people).map((person) => person.userId)).toEqual(['me', 'a', 'b', 'z']);
  });

  it('SHOULD NOT change the input AND keep a stable order for equal names', () => {
    const people = [
      { name: 'Ana', userId: 'u2' },
      { name: 'Ana', userId: 'u1' },
    ];

    expect(orderPeople('x', people).map((person) => person.userId)).toEqual(['u1', 'u2']);
    expect(people[0].userId).toBe('u2');
  });
});
