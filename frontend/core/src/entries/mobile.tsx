import { showBootstrapError } from './showBootstrapError';

void import('@/mobile').then(({ bootstrap }) => bootstrap()).catch(showBootstrapError);
