import { showBootstrapError } from './showBootstrapError';

void import('@/desktop').then(({ bootstrap }) => bootstrap()).catch(showBootstrapError);
