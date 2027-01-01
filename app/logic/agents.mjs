import {agents as policies} from './policy.mjs';
import {fromTable} from './learner.mjs';
import weights from './weights.mjs';
export const agents=Object.freeze({...policies,learned:fromTable(weights.q)});
