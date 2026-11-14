import { Injectable } from '@nestjs/common';
import { FailureCodeType } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { RCA_KNOWLEDGE } from './prompts/rca-knowledge';

const TYPE_HEADINGS: Record<FailureCodeType, string> = {
  MODE: 'Failure modes',
  MECHANISM: 'Failure mechanisms',
  CAUSE: 'Failure causes',
};

/**
 * Builds the long, fixed first system block: RCA knowledge plus the complete
 * failure code list. It is built once and reused so the prompt cache hits.
 */
@Injectable()
export class AiKnowledgeService {
  private systemText?: Promise<string>;

  constructor(private readonly prisma: PrismaService) {}

  getSystemText(): Promise<string> {
    this.systemText ??= this.build().catch((error: unknown) => {
      this.systemText = undefined;
      throw error;
    });
    return this.systemText;
  }

  private async build(): Promise<string> {
    const codes = await this.prisma.failureCode.findMany({
      select: {
        type: true,
        code: true,
        label: true,
        description: true,
        assetClasses: { select: { code: true }, orderBy: { code: 'asc' } },
      },
      orderBy: [{ type: 'asc' }, { code: 'asc' }],
    });
    const sections = Object.values(FailureCodeType).map((type) => {
      const lines = codes
        .filter((code) => code.type === type)
        .map((code) => {
          const classes = code.assetClasses.map((assetClass) => assetClass.code).join(', ');
          return `- ${code.code}: ${code.label}. ${code.description}. Classes: ${classes || 'all'}`;
        });
      return `${TYPE_HEADINGS[type]}:\n${lines.join('\n')}`;
    });
    return `${RCA_KNOWLEDGE}\n\n<failure_code_list>\n${sections.join('\n\n')}\n</failure_code_list>`;
  }
}
