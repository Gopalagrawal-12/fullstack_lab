import { normalizeMode, validateAndNormalizeText } from '../domain/textRules.js';
import { toTextMetadata } from '../models/Text.js';
import { AppError } from '../utils/AppError.js';
import { ERROR_CODES } from '../utils/errorCodes.js';

export function createTextService({ textRepo }) {
  return {
    async listPublicMetadata({ mode, difficulty, search, pagination }) {
      const normalizedMode = mode ? normalizeMode(mode) : undefined;
      const { items, total } = await textRepo.listActiveMetadata({
        mode: normalizedMode,
        difficulty: difficulty || undefined,
        search: search || undefined,
        ...pagination,
      });
      return { items: items.map(toTextMetadata), total };
    },

    async submit({ userId, body, mode, title, source }) {
      const clean = validateAndNormalizeText(body, mode);
      const existing = await textRepo.findByHash(clean.bodyHash);
      if (existing) {
        throw new AppError({
          code: ERROR_CODES.CONFLICT,
          httpStatus: 409,
          message: 'An identical text already exists in the registry.',
        });
      }
      const created = await textRepo.create({
        ...clean,
        title: title || '',
        source: source || '',
        status: 'PENDING',
        submittedBy: userId,
      });
      return toTextMetadata(created);
    },

    async listMine(userId) {
      const docs = await textRepo.listBySubmitter(userId);
      return docs.map((d) => ({
        ...toTextMetadata(d),
        body: d.body,
      }));
    },

    async adminList({ status, mode, pagination }) {
      const normalizedMode = mode ? normalizeMode(mode) : undefined;
      const { items, total } = await textRepo.listAdmin({
        status,
        mode: normalizedMode,
        ...pagination,
      });
      return {
        items: items.map((t) => ({ ...toTextMetadata(t), body: t.body })),
        total,
      };
    },

    async adminCreate({ userId, body, mode, title, source, status = 'ACTIVE' }) {
      const clean = validateAndNormalizeText(body, mode);
      const existing = await textRepo.findByHash(clean.bodyHash);
      if (existing) {
        throw new AppError({
          code: ERROR_CODES.CONFLICT,
          httpStatus: 409,
          message: 'Duplicate text.',
        });
      }
      const created = await textRepo.create({
        ...clean,
        title: title || '',
        source: source || '',
        status,
        submittedBy: userId,
      });
      return { ...toTextMetadata(created), body: created.body };
    },

    async adminUpdate(id, patch) {
      const current = await textRepo.findById(id);
      if (!current) {
        throw new AppError({
          code: ERROR_CODES.NOT_FOUND,
          httpStatus: 404,
          message: 'Text not found.',
        });
      }

      const nextPatch = {};
      if (patch.status) {
        nextPatch.status = patch.status === 'APPROVED' ? 'ACTIVE' : patch.status;
      }
      if (patch.title !== undefined) nextPatch.title = patch.title;
      if (patch.source !== undefined) nextPatch.source = patch.source;
      if (patch.body !== undefined || patch.mode !== undefined) {
        const clean = validateAndNormalizeText(
          patch.body ?? current.body,
          patch.mode ?? current.mode
        );
        Object.assign(nextPatch, clean);
      }

      const updated = await textRepo.updateById(id, nextPatch);
      return { ...toTextMetadata(updated), body: updated.body };
    },
  };
}
