import { Injectable } from '@nestjs/common';

import { User } from '@db/client';
import { Database } from '@shared/infra/db/Database';
import { IUserDatasource } from '@user/data/repository/datasource/IUserDatasource';

@Injectable()
export class UserDatasource implements IUserDatasource {
  constructor(private readonly db: Database) {}

  async create(user: User): Promise<User> {
    const { email, id, language, name, password_hash, photo_url } = user;
    return this.db.client.user.create({
      data: {
        email,
        id,
        language,
        name,
        password_hash,
        photo_url,
      },
    });
  }

  async delete(id: string): Promise<void> {
    await this.db.client.user.deleteMany({ where: { id } });
  }

  async existsById(id: string): Promise<boolean> {
    const found = await this.db.client.user.findUnique({ select: { id: true }, where: { id } });

    return found !== null;
  }

  async findByEmail(email: string): Promise<null | User> {
    return this.db.client.user.findFirst({
      where: {
        email,
      },
    });
  }

  async findById(id: string): Promise<null | User> {
    return this.db.client.user.findUnique({
      where: {
        id,
      },
    });
  }

  async findByIds(ids: string[]): Promise<User[]> {
    return this.db.client.user.findMany({ where: { id: { in: ids } } });
  }

  async update(user: User): Promise<User> {
    const { email, id, language, name, password_hash, photo_url } = user;

    return this.db.client.user.update({
      data: {
        email,
        language,
        name,
        password_hash,
        photo_url,
      },
      where: {
        id: id,
      },
    });
  }

  async updateLanguage(id: string, language: string): Promise<User> {
    return this.db.client.user.update({ data: { language }, where: { id } });
  }
}
