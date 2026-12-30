import DeployConfig from './DeployConfig.js';
import WikiployLite from './WikiployLite.js';
import * as verlib from './version.js';
import { userPrompt, setupSummary } from './userPrompt.js';
import { loadDeployConfigs, parseDeployConfigs } from './configLoader.js';

const Wikiploy = WikiployLite;

export {
	DeployConfig,
	verlib,
	userPrompt,
	setupSummary,
	loadDeployConfigs,
	parseDeployConfigs,
	WikiployLite,
	Wikiploy
};