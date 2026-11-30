import { PostgresEntityRevisionRepository } from './postgres-entity-revision-repository';
import { PostgresShareLinkRepository } from './postgres-share-link-repository';
import { PostgresVideoChapterRepository } from './postgres-video-chapter-repository';
import { PostgresVideoCorrectionRepository } from './postgres-video-correction-repository';
import { PostgresVideoExperimentRepository } from './postgres-video-experiment-repository';
import { PostgresVideoGenerationRepository } from './postgres-video-generation-repository';
import { PostgresVideoPasswordRepository } from './postgres-video-password-repository';
import { PostgresVideoPublishScheduleRepository } from './postgres-video-publish-schedule-repository';
import type { PostgresDatabase } from './types';

/** Revisions, chapters, corrections, share links, passwords, publish schedules and experiments: the repositories behind a creator's video tools. */
export abstract class PostgresVideoToolsRepositories {
  readonly entityRevisions: PostgresEntityRevisionRepository;
  readonly videoChapters: PostgresVideoChapterRepository;
  readonly videoCorrections: PostgresVideoCorrectionRepository;
  readonly shareLinks: PostgresShareLinkRepository;
  readonly videoPasswords: PostgresVideoPasswordRepository;
  readonly videoPublishSchedules: PostgresVideoPublishScheduleRepository;
  readonly videoExperiments: PostgresVideoExperimentRepository;
  readonly videoGenerations: PostgresVideoGenerationRepository;

  constructor(db: PostgresDatabase) {
    this.entityRevisions = new PostgresEntityRevisionRepository(db);
    this.videoChapters = new PostgresVideoChapterRepository(db);
    this.videoCorrections = new PostgresVideoCorrectionRepository(db);
    this.shareLinks = new PostgresShareLinkRepository(db);
    this.videoPasswords = new PostgresVideoPasswordRepository(db);
    this.videoPublishSchedules = new PostgresVideoPublishScheduleRepository(db);
    this.videoExperiments = new PostgresVideoExperimentRepository(db);
    this.videoGenerations = new PostgresVideoGenerationRepository(db);
  }
}
