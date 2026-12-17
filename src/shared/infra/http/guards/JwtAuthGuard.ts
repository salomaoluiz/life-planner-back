import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { IS_PUBLIC_KEY, IS_PUBLIC_WHEN_SIGNED_KEY } from '@shared/infra/http/decorators/Public';
import { TOKEN_SCOPE_KEY, TokenScopeValue } from '@shared/infra/http/decorators/TokenScope';
import {
  API_TOKEN_AUTH,
  IApiTokenAuth,
  IUserExistsCheck,
  USER_EXISTS_CHECK,
} from '@shared/infra/http/guards/types';
import { IJwtProvider } from '@shared/infra/jwt/types';

const SCOPED_TOKEN_PREFIX = 'lpt_';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    @Inject('IJwtProvider') private readonly jwtProvider: IJwtProvider,
    private readonly reflector: Reflector,
    @Inject(USER_EXISTS_CHECK) private readonly userExistsCheck: IUserExistsCheck,
    @Inject(API_TOKEN_AUTH) private readonly apiTokenAuth: IApiTokenAuth,
  ) {}

  async canActivate(context: ExecutionContext) {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const signedPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_WHEN_SIGNED_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (signedPublic && typeof request.query?.sig === 'string') {
      return true;
    }

    const tokenScope = this.reflector.getAllAndOverride<TokenScopeValue | undefined>(
      TOKEN_SCOPE_KEY,
      [context.getHandler(), context.getClass()],
    );
    const token = this.extractTokenFromHeader(request);
    if (!token) {
      throw new UnauthorizedException();
    }

    // Spec 165 FR 20: `lpt_...` tokens reach only a route with a matching @TokenScope; any other route rejects them.
    if (token.startsWith(SCOPED_TOKEN_PREFIX)) {
      if (!tokenScope) {
        throw new UnauthorizedException();
      }

      const authenticated = await this.apiTokenAuth.authenticate(token);

      if (authenticated.scope !== tokenScope) {
        throw new UnauthorizedException();
      }

      request['apiToken'] = {
        id: authenticated.id,
        owner: authenticated.owner,
        ownerId: authenticated.ownerId,
        scope: authenticated.scope,
        userId: authenticated.userId,
      };
      request['user'] = { id: authenticated.userId };

      return true;
    }

    // A route marked @TokenScope is token-only: a normal JWT never reaches it.
    if (tokenScope) {
      throw new UnauthorizedException();
    }

    let userId: string | undefined;

    try {
      const tokenParsed = await this.jwtProvider.verify(token);

      request['user'] = tokenParsed.user;
      userId = tokenParsed.user?.id;
    } catch {
      throw new UnauthorizedException();
    }

    // Outside the try: a failing lookup is a server error, never a 401 (the app logs out on 401).
    if (!userId || !(await this.userExistsCheck.execute(userId))) {
      throw new UnauthorizedException();
    }

    return true;
  }

  private extractTokenFromHeader(request: {
    headers: { authorization?: string };
  }): string | undefined {
    const [type, token] = request.headers?.authorization?.split(' ') ?? [];

    return type === 'Bearer' ? token : undefined;
  }
}
