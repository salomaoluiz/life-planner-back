import { Test } from '@nestjs/testing';

import { JwtPayload } from '@shared/infra/jwt/types';

import { AccountDeletionService } from './account-deletion.service';
import { UpdateUserInput } from './dto/update-user.dto';
import { UserController } from './user.controller';
import { UserService } from './user.service';

// region Mocks

const userMock = {
  createdAt: new Date(),
  email: 'test@example.com',
  id: 'user-uuid-123',
  name: 'Test User',
  updatedAt: new Date(),
};

const updateUserInputMock: UpdateUserInput = {
  name: 'Updated Name',
};

const updatedUserMock = {
  ...userMock,
  ...updateUserInputMock,
};

const requestMock = {
  user: {
    id: 'user-uuid-123',
  },
} as JwtPayload & Request;

const accountDeletionServiceMock = { deleteAccount: jest.fn() };

const userServiceMock = {
  findById: jest.fn().mockResolvedValue(userMock),
  findMe: jest.fn().mockResolvedValue({ ...userMock, families: [] }),
  update: jest.fn().mockResolvedValue(updatedUserMock),
  updateMe: jest.fn().mockResolvedValue({ ...userMock, families: [], language: 'pt-BR' }),
};

// endregion Mocks

// region Spies

// endregion Spies

let setup: UserController;

beforeEach(async () => {
  jest.clearAllMocks();

  const module = await Test.createTestingModule({
    controllers: [UserController],
    providers: [
      {
        provide: AccountDeletionService,
        useValue: accountDeletionServiceMock,
      },
      {
        provide: UserService,
        useValue: userServiceMock,
      },
    ],
  }).compile();

  setup = module.get<UserController>(UserController);
});

const mocks = {
  accountDeletionService: accountDeletionServiceMock,
  request: requestMock,
  updatedUser: updatedUserMock,
  updateUserInput: updateUserInputMock,
  user: userMock,
  userService: userServiceMock,
};

const spies = {};

export { mocks, setup, spies };
