import { ApiProperty } from '@nestjs/swagger';
import { UserRole } from '../generated/prisma/enums';

export class UserDto {
  id!: string;
  name!: string;
  email!: string;
  @ApiProperty({ enum: UserRole, enumName: 'UserRole' })
  role!: UserRole;
  jobTitle!: string;
}

/** Compact user reference embedded in other resources */
export class UserRefDto {
  id!: string;
  name!: string;
  jobTitle!: string;
}

export const USER_REF_SELECT = { id: true, name: true, jobTitle: true } as const;
