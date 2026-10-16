const enforceArrowFcRule = require('./eslint-rules/enforce-arrow-fc');

module.exports = {
    plugins: {
        custom: {
            rules: {
                'enforce-arrow-fc':
                    enforceArrowFcRule.rules['enforce-arrow-fc'],
            },
        },
    },
    rules: {
        'custom/enforce-arrow-fc': 'error',
    },
};
