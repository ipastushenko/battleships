import { z } from 'zod';

import { nicknameSchema } from './common.validators.js';

export const renamePlayerSchema = z.object({ nickname: nicknameSchema }).strict();
