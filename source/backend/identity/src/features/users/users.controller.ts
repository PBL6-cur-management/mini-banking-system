import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Query } from '@nestjs/common';
import { Auth, CurrentUser } from '../../common/auth/auth.decorators';
import { Role, type UserContext } from '../../common/auth/user-context';
import { ListUsersQuery } from './dto/list-users.query';
import { UpdateProfileRequest } from './dto/update-profile.request';
import { UpdateUserStatusRequest } from './dto/update-user-status.request';
import { UsersService } from './users.service';

@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Patch('me') @Auth(Role.CUSTOMER)
  updateMe(@CurrentUser() user: UserContext, @Body() body: UpdateProfileRequest) {
    return this.users.updatePhone(user.id, body.phone);
  }

  @Get() @Auth(Role.STAFF)
  search(@Query() query: ListUsersQuery) {
    return this.users.search(query);
  }

  @Get(':id') @Auth(Role.STAFF)
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.users.getCustomer(id);
  }

  @Patch(':id/status') @Auth(Role.STAFF)
  setStatus(@Param('id', ParseUUIDPipe) id: string, @Body() body: UpdateUserStatusRequest) {
    return this.users.setStatus(id, body.status);
  }
}
