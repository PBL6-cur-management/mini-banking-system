import { Body, Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { Auth, CurrentUser } from '../../common/auth/auth.decorators';
import type { UserContext } from '../../common/auth/user-context';
import { AuthService } from './auth.service';
import { ChangePasswordRequest } from './dto/change-password.request';
import { LoginRequest } from './dto/login.request';
import { RefreshRequest } from './dto/refresh.request';
import { RegisterRequest } from './dto/register.request';
import { PasswordChangeService } from './password-change.service';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly passwords: PasswordChangeService,
  ) {}

  @Post('register')
  register(@Body() body: RegisterRequest) {
    return this.auth.register(body);
  }

  @Post('login') @HttpCode(HttpStatus.OK)
  login(@Body() body: LoginRequest) {
    return this.auth.login(body);
  }

  @Post('refresh') @HttpCode(HttpStatus.OK)
  refresh(@Body() body: RefreshRequest) {
    return this.auth.refresh(body);
  }

  @Post('logout') @Auth() @HttpCode(HttpStatus.NO_CONTENT)
  logout(@CurrentUser() user: UserContext, @Body() body: RefreshRequest) {
    return this.auth.logout(user.id, body);
  }

  @Get('me') @Auth()
  me(@CurrentUser() user: UserContext) {
    return this.auth.me(user.id);
  }

  @Post('change-password') @Auth() @HttpCode(HttpStatus.OK)
  changePassword(@CurrentUser() user: UserContext, @Body() body: ChangePasswordRequest) {
    return this.passwords.change(user.id, body);
  }
}
