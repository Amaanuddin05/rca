import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { UserRole } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { UserDto } from './users.dto';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  list(): Promise<UserDto[]> {
    return this.prisma.user.findMany({
      select: { id: true, name: true, email: true, role: true, jobTitle: true },
      orderBy: { name: 'asc' },
    });
  }

  /** Loads the acting user and checks the role when roles are given. */
  async requireActor(userId: string, allowedRoles?: UserRole[]): Promise<UserDto> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, email: true, role: true, jobTitle: true },
    });
    if (!user) {
      throw new NotFoundException(`User ${userId} not found`);
    }
    if (allowedRoles && !allowedRoles.includes(user.role)) {
      throw new ForbiddenException(
        `This action needs one of the roles: ${allowedRoles.join(', ')}`,
      );
    }
    return user;
  }
}
