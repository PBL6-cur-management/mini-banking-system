import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { Auth, CurrentUser } from '../../common/auth/auth.decorators';
import { Role, UserContext } from '../../common/auth/user-context';
import { BeneficiariesService, beneficiaryNotFound } from './beneficiaries.service';
import { CreateBeneficiaryRequest } from './dto/create-beneficiary.request';
import { UpdateBeneficiaryRequest } from './dto/update-beneficiary.request';

const beneficiaryIdPipe = new ParseUUIDPipe({ exceptionFactory: beneficiaryNotFound });
@Controller('beneficiaries')
export class BeneficiariesController {
  constructor(private readonly beneficiaries: BeneficiariesService) {}
  @Get() @Auth(Role.CUSTOMER)
  list(@CurrentUser() user: UserContext) { return this.beneficiaries.list(user.id); }
  @Post() @Auth(Role.CUSTOMER)
  create(@CurrentUser() user: UserContext, @Body() body: CreateBeneficiaryRequest) { return this.beneficiaries.create(user.id, body); }
  @Patch(':id') @Auth(Role.CUSTOMER)
  rename(@CurrentUser() user: UserContext, @Param('id', beneficiaryIdPipe) id: string, @Body() body: UpdateBeneficiaryRequest) {
    return this.beneficiaries.rename(user.id, id, body.nickname);
  }
  @Delete(':id') @Auth(Role.CUSTOMER) @HttpCode(HttpStatus.NO_CONTENT)
  remove(@CurrentUser() user: UserContext, @Param('id', beneficiaryIdPipe) id: string) { return this.beneficiaries.remove(user.id, id); }
}
