'use strict';

// These public string-only children APIs already render their children through Text.
const textConsumers = new Set(['Text', 'ChatTitle', 'ChatPreviewText', 'ChatTime', 'FloatingLabel']);

const typographyTags = new Set([
    'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'strong', 'em', 'small',
    'code', 'pre', 'blockquote', 'q', 'cite', 'abbr', 'time', 'sub', 'sup',
    'kbd', 'samp', 'b', 'i', 'u', 's', 'del', 'ins', 'mark', 'dfn', 'var',
    'address', 'bdi', 'bdo', 'data', 'dd', 'dt', 'figcaption', 'legend',
    'rp', 'rt', 'ruby', 'output', 'text', 'title', 'tspan',
]);

function unwrap(node) {
    while (node && ['TSAsExpression', 'TSTypeAssertion', 'TSNonNullExpression', 'TSInstantiationExpression'].includes(node.type)) {
        node = node.expression;
    }
    return node;
}

function literalText(node) {
    node = unwrap(node);
    if (node?.type === 'Literal' && ['string', 'number'].includes(typeof node.value)) {
        return String(node.value);
    }
    if (node?.type === 'TemplateLiteral' && node.expressions.length === 0) {
        return node.quasis[0].value.cooked ?? node.quasis[0].value.raw;
    }
    return '';
}

module.exports = {
    meta: {
        type: 'suggestion',
        docs: { description: 'Render UI typography through the shared Text component.' },
        schema: [],
        messages: {
            nativeTag: 'Use Text with as="{{tag}}" instead of a native typography element.',
            rawText: 'Render visible text inside the shared Text component.',
        },
    },
    create(context) {
        const textNames = new Set(textConsumers);
        const factoryNames = new Set(['createElement']);
        const reactNames = new Set(['React']);
        const namespaceNames = new Set();

        function isTextName(node) {
            node = unwrap(node);
            if (node?.type === 'JSXIdentifier' || node?.type === 'Identifier') {
                return textNames.has(node.name);
            }
            if (node?.type === 'JSXMemberExpression' || node?.type === 'MemberExpression') {
                return namespaceNames.has(node.object.name) && textConsumers.has(node.property.name);
            }
            return false;
        }

        function insideText(node) {
            for (let parent = node.parent; parent; parent = parent.parent) {
                if (parent.type === 'JSXElement' && isTextName(parent.openingElement.name)) return true;
            }
            return false;
        }

        function reportText(node) {
            node = unwrap(node);
            if (!node) return;
            if (node.type === 'TemplateLiteral' && node.expressions.length > 0 || /\S/u.test(literalText(node))) {
                context.report({ node, messageId: 'rawText' });
                return;
            }
            if (node.type === 'ArrayExpression') {
                for (const child of node.elements) reportText(child);
            } else if (node.type === 'ConditionalExpression') {
                reportText(node.consequent);
                reportText(node.alternate);
            } else if (node.type === 'LogicalExpression') {
                // The left side of && is a condition; || and ?? can render either side.
                if (node.operator !== '&&') reportText(node.left);
                reportText(node.right);
            } else if (node.type === 'SpreadElement') {
                reportText(node.argument);
            }
        }

        return {
            Program(node) {
                for (const declaration of node.body) {
                    if (declaration.type !== 'ImportDeclaration') continue;
                    for (const specifier of declaration.specifiers) {
                        if (specifier.type === 'ImportSpecifier' && textConsumers.has(specifier.imported.name)) {
                            textNames.add(specifier.local.name);
                        }
                        if (specifier.type === 'ImportNamespaceSpecifier') namespaceNames.add(specifier.local.name);
                        if (declaration.source.value !== 'react') continue;
                        if (specifier.type === 'ImportSpecifier' && specifier.imported.name === 'createElement') {
                            factoryNames.add(specifier.local.name);
                        }
                        if (specifier.type !== 'ImportSpecifier') reactNames.add(specifier.local.name);
                    }
                }
            },
            JSXOpeningElement(node) {
                if (node.name.type === 'JSXIdentifier' && typographyTags.has(node.name.name)) {
                    context.report({ node, messageId: 'nativeTag', data: { tag: node.name.name } });
                }
            },
            JSXText(node) {
                if (/\S/u.test(node.value) && !insideText(node)) context.report({ node, messageId: 'rawText' });
            },
            JSXExpressionContainer(node) {
                if (['JSXElement', 'JSXFragment'].includes(node.parent.type) && !insideText(node)) {
                    reportText(node.expression);
                }
            },
            CallExpression(node) {
                const callee = unwrap(node.callee);
                const isFactory = callee.type === 'Identifier' && factoryNames.has(callee.name)
                    || callee.type === 'MemberExpression' && reactNames.has(callee.object.name)
                    && (callee.computed ? callee.property.value : callee.property.name) === 'createElement';
                if (!isFactory) return;
                const tag = unwrap(node.arguments[0]);
                if (tag?.type !== 'Literal' || typeof tag.value !== 'string') return;
                if (typographyTags.has(tag.value)) {
                    context.report({ node: tag, messageId: 'nativeTag', data: { tag: tag.value } });
                    return;
                }
                for (const child of node.arguments.slice(2)) reportText(child);
                const props = unwrap(node.arguments[1]);
                if (props?.type !== 'ObjectExpression') return;
                for (const property of props.properties) {
                    if (property.type === 'Property' && !property.computed
                        && (property.key.name ?? property.key.value) === 'children') reportText(property.value);
                }
            },
        };
    },
};
