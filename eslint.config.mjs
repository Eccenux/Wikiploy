import { defineConfig } from 'eslint/config';
import js from '@eslint/js';
import globals from 'globals';

export default defineConfig([
	js.configs.recommended,
	{
		languageOptions: {
			ecmaVersion: 'latest',
			sourceType: 'module',
			globals: {
				...globals.node,
				...globals.browser,
				$: 'writable',
				mw: 'writable',
			},
		},
		rules: {
			'no-prototype-builtins': 'off',
			'indent': ['error', 'tab', {
				SwitchCase: 1,
			}],
			// 'array-bracket-newline': ['error', { multiline: true, minItems: 3 }],
			// 'array-element-newline': ['error', { multiline: true }],
			'array-element-newline': ['error', 'consistent'],
		},
	},
]);
