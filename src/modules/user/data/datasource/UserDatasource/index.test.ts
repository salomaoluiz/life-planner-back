import { mocks, setup, spies } from './index.mocks';

describe('Method findByEmail', () => {
  it('SHOULD return the user WHEN found', async () => {
    spies.findFirst.mockResolvedValue(mocks.user);

    const result = await setup.findByEmail(mocks.email);

    expect(result).toEqual(mocks.user);
    expect(spies.findFirst).toHaveBeenCalledTimes(1);
    expect(spies.findFirst).toHaveBeenCalledWith({
      where: {
        email: mocks.email,
      },
    });
  });

  it('SHOULD return null WHEN user is NOT found', async () => {
    spies.findFirst.mockResolvedValue(null);

    const result = await setup.findByEmail(mocks.email);

    expect(result).toBeNull();
    expect(spies.findFirst).toHaveBeenCalledTimes(1);
    expect(spies.findFirst).toHaveBeenCalledWith({
      where: {
        email: mocks.email,
      },
    });
  });
});

describe('Method findById', () => {
  it('SHOULD return the user WHEN found', async () => {
    spies.findUnique.mockResolvedValue(mocks.user);

    const result = await setup.findById(mocks.id);

    expect(result).toEqual(mocks.user);
    expect(spies.findUnique).toHaveBeenCalledTimes(1);
    expect(spies.findUnique).toHaveBeenCalledWith({
      where: {
        id: mocks.id,
      },
    });
  });

  it('SHOULD return null WHEN user is NOT found', async () => {
    spies.findUnique.mockResolvedValue(null);

    const result = await setup.findById(mocks.id);

    expect(result).toBeNull();
    expect(spies.findUnique).toHaveBeenCalledTimes(1);
    expect(spies.findUnique).toHaveBeenCalledWith({
      where: {
        id: mocks.id,
      },
    });
  });
});

describe('Method create', () => {
  it('SHOULD save AND return the user', async () => {
    spies.create.mockResolvedValue(mocks.user);

    const result = await setup.create(mocks.user);

    expect(result).toEqual(mocks.user);
    expect(spies.create).toHaveBeenCalledTimes(1);
    expect(spies.create).toHaveBeenCalledWith({
      data: {
        email: mocks.user.email,
        id: mocks.user.id,
        language: mocks.user.language,
        name: mocks.user.name,
        password_hash: mocks.user.password_hash,
        photo_url: mocks.user.photo_url,
      },
    });
  });
});

describe('Method update', () => {
  it('SHOULD update AND return the user', async () => {
    spies.update.mockResolvedValue(mocks.user);

    const result = await setup.update(mocks.user);

    expect(result).toEqual(mocks.user);
    expect(spies.update).toHaveBeenCalledTimes(1);
    expect(spies.update).toHaveBeenCalledWith({
      data: {
        email: mocks.user.email,
        language: mocks.user.language,
        name: mocks.user.name,
        password_hash: mocks.user.password_hash,
        photo_url: mocks.user.photo_url,
      },
      where: {
        id: mocks.user.id,
      },
    });
  });
});

describe('Method update', () => {
  it('SHOULD update AND return the user', async () => {
    spies.update.mockResolvedValue(mocks.user);

    const result = await setup.update(mocks.user);

    expect(result).toEqual(mocks.user);
    expect(spies.update).toHaveBeenCalledTimes(1);
    expect(spies.update).toHaveBeenCalledWith({
      data: {
        email: mocks.user.email,
        language: mocks.user.language,
        name: mocks.user.name,
        password_hash: mocks.user.password_hash,
        photo_url: mocks.user.photo_url,
      },
      where: {
        id: mocks.user.id,
      },
    });
  });
});

describe('Method findByIds', () => {
  it('SHOULD fetch all users whose id is in the list', async () => {
    spies.findMany.mockResolvedValue([mocks.user]);

    const result = await setup.findByIds(mocks.ids);

    expect(result).toEqual([mocks.user]);
    expect(spies.findMany).toHaveBeenCalledWith({ where: { id: { in: mocks.ids } } });
  });
});

describe('Method existsById', () => {
  it('SHOULD select only the id by primary key AND return true WHEN the row exists', async () => {
    spies.findUnique.mockResolvedValueOnce({ id: mocks.id });

    expect(await setup.existsById(mocks.id)).toBe(true);
    expect(spies.findUnique).toHaveBeenCalledWith({
      select: { id: true },
      where: { id: mocks.id },
    });
  });

  it('SHOULD return false WHEN there is no row', async () => {
    spies.findUnique.mockResolvedValueOnce(null);

    expect(await setup.existsById('missing')).toBe(false);
  });
});

describe('Method delete', () => {
  it('SHOULD delete by id without failing WHEN the row is already gone', async () => {
    spies.deleteMany.mockResolvedValue({ count: 0 });

    await expect(setup.delete(mocks.id)).resolves.toBeUndefined();
    expect(spies.deleteMany).toHaveBeenCalledWith({ where: { id: mocks.id } });
  });
});

describe('Method updateLanguage', () => {
  it('SHOULD write only the language of the given user', async () => {
    spies.update.mockResolvedValue({ ...mocks.user, language: 'pt-BR' });

    const result = await setup.updateLanguage(mocks.id, 'pt-BR');

    expect(result.language).toBe('pt-BR');
    expect(spies.update).toHaveBeenCalledWith({
      data: { language: 'pt-BR' },
      where: { id: mocks.id },
    });
  });
});
