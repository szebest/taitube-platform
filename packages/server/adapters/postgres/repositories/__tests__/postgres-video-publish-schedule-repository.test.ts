import { postgresSubject } from '../../../__tests__/contract/postgres-subject';
import { describeVideoPublishScheduleRepositoryContract } from '../../../__tests__/contract/video-publish-schedule-repository.contract';

describeVideoPublishScheduleRepositoryContract(postgresSubject);
