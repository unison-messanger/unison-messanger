'use strict';

function isComponentName(name) {
    return typeof name === 'string' && /^[A-Z]/.test(name);
}

function isFCTypeName(typeName) {
    if (!typeName) {
        return false;
    }

    if (typeName.type === 'Identifier') {
        return (
            typeName.name === 'FC' || typeName.name === 'FunctionComponent'
        );
    }

    if (typeName.type === 'TSQualifiedName') {
        return (
            typeName.left.type === 'Identifier' &&
            typeName.left.name === 'React' &&
            typeName.right.type === 'Identifier' &&
            (typeName.right.name === 'FC' ||
                typeName.right.name === 'FunctionComponent')
        );
    }

    return false;
}

function isFCTypeAnnotation(typeAnnotation) {
    if (!typeAnnotation || typeAnnotation.type !== 'TSTypeAnnotation') {
        return false;
    }

    let typeNode = typeAnnotation.typeAnnotation;

    // Unwrap FC<Props> / React.FC<Props>
    while (typeNode) {
        if (typeNode.type === 'TSTypeReference') {
            return isFCTypeName(typeNode.typeName);
        }

        if (
            typeNode.type === 'TSParenthesizedType' ||
            typeNode.type === 'TSTypeOperator'
        ) {
            typeNode = typeNode.typeAnnotation;
            continue;
        }

        break;
    }

    return false;
}

function paramHasTypeAnnotation(param) {
    if (!param) {
        return false;
    }

    if (param.typeAnnotation) {
        return true;
    }

    if (param.type === 'AssignmentPattern') {
        return Boolean(param.left?.typeAnnotation);
    }

    if (param.type === 'RestElement') {
        return Boolean(param.typeAnnotation);
    }

    return false;
}

function hasParamTypeAnnotations(params) {
    return params.some(paramHasTypeAnnotation);
}

function isForwardRefOrMemo(node) {
    const parent = node.parent;
    if (!parent || parent.type !== 'CallExpression') {
        return false;
    }

    const callee = parent.callee;
    if (callee.type === 'Identifier') {
        return callee.name === 'forwardRef' || callee.name === 'memo';
    }

    if (
        callee.type === 'MemberExpression' &&
        !callee.computed &&
        callee.property.type === 'Identifier'
    ) {
        return (
            callee.property.name === 'forwardRef' ||
            callee.property.name === 'memo'
        );
    }

    return false;
}

module.exports = {
    rules: {
        'enforce-arrow-fc': {
            meta: {
                type: 'suggestion',
                docs: {
                    description:
                        'Enforce React components as const Name: FC<Props> = (...) => ..., without props typed on parameters',
                },
                schema: [],
                messages: {
                    useArrowFc:
                        'Declare React components as `const {{name}}: FC<Props> = (...) => ...` instead of a function declaration.',
                    useFcAnnotation:
                        'Type React components as `const {{name}}: FC<Props> = (...) => ...`, not by annotating props on parameters.',
                    noParamPropsType:
                        'Do not type component props on parameters. Use `const {{name}}: FC<Props> = (...) => ...` instead of `(...): Props`.',
                },
            },
            create(context) {
                return {
                    FunctionDeclaration(node) {
                        if (!node.id || !isComponentName(node.id.name)) {
                            return;
                        }

                        if (isForwardRefOrMemo(node)) {
                            return;
                        }

                        context.report({
                            node,
                            messageId: 'useArrowFc',
                            data: { name: node.id.name },
                        });
                    },

                    VariableDeclarator(node) {
                        if (
                            node.id.type !== 'Identifier' ||
                            !isComponentName(node.id.name)
                        ) {
                            return;
                        }

                        const init = node.init;
                        if (!init) {
                            return;
                        }

                        if (
                            init.type !== 'ArrowFunctionExpression' &&
                            init.type !== 'FunctionExpression'
                        ) {
                            return;
                        }

                        if (isForwardRefOrMemo(init)) {
                            return;
                        }

                        const name = node.id.name;
                        const hasFc = isFCTypeAnnotation(node.id.typeAnnotation);
                        const hasParamTypes = hasParamTypeAnnotations(
                            init.params,
                        );

                        if (hasParamTypes) {
                            context.report({
                                node: init.params.find(paramHasTypeAnnotation),
                                messageId: 'noParamPropsType',
                                data: { name },
                            });
                        }

                        if (!hasFc) {
                            context.report({
                                node: node.id,
                                messageId: 'useFcAnnotation',
                                data: { name },
                            });
                        }
                    },
                };
            },
        },
    },
};
