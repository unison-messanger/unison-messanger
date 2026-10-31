'use strict';

const { describe, it } = require('node:test');
const { RuleTester } = require('eslint');
const { parser } = require('typescript-eslint');
const rule = require('./enforce-text.cjs');

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

const tester = new RuleTester({
    languageOptions: { parser, ecmaVersion: 'latest', sourceType: 'module', parserOptions: { ecmaFeatures: { jsx: true } } },
});

tester.run('enforce-text', rule, {
    valid: [
        '<Text as="h2">Heading</Text>',
        '<Text><>Nested text</></Text>',
        '<ChatTitle>Design team</ChatTitle>',
        '<ChatPreviewText>Preview</ChatPreviewText>',
        '<ChatTime value="2026-10-27T12:00:00Z">12:00</ChatTime>',
        '<FloatingLabel isFloating>Label</FloatingLabel>',
        "import { ChatTitle as Title, ChatPreviewText as Preview, ChatTime as Time, FloatingLabel as Label } from '@unison-messanger/ui-kit'; const node = <><Title>Design team</Title><Preview>Preview</Preview><Time value='date'>12:00</Time><Label isFloating>Label</Label></>;",
        "import * as Kit from '@unison-messanger/ui-kit'; const node = <><Kit.ChatTitle>Design team</Kit.ChatTitle><Kit.ChatPreviewText>Preview</Kit.ChatPreviewText><Kit.ChatTime value='date'>12:00</Kit.ChatTime><Kit.FloatingLabel isFloating>Label</Kit.FloatingLabel></>;",
        '<span className="icon"><Icon /></span>',
        '<label htmlFor="name"><Text>Name</Text><input id="name" /></label>',
        '<div aria-label="Name" title="Hint">{content}</div>',
        '<div>{" "}</div>',
        '<div>{` `}</div>',
        '<div>{[content, null, condition && <Text>Label</Text>]}</div>',
        '<div>{condition ? content : <Text>Label</Text>}</div>',
        '<div>{"condition" && content}</div>',
        '<div>{label || content}</div>',
        '<div>{condition ? items : [<Text key="label">Label</Text>]}</div>',
        '<Text>{`Hello ${name}`}</Text>',
        "import { Text as Typography } from '@unison-messanger/ui-kit'; const node = <Typography>Label</Typography>;",
        "import * as Kit from '@unison-messanger/ui-kit'; const node = <Kit.Text>Label</Kit.Text>;",
        "createElement(Text<'p'>, { as: 'p' }, 'Paragraph')",
        "createElement('div', null, createElement(Text, null, 'Text'))",
        "createElement('div', { title: 'Title', 'aria-label': 'Description', children: content })",
        "createElement('div', null, ' ')",
        "createElement(Button, { children: 'Continue' })",
        "const title = 'HTML document title remains data';",
    ],
    invalid: [
        { code: '<h1 />', errors: [{ messageId: 'nativeTag' }] },
        { code: '<output />', errors: [{ messageId: 'nativeTag' }] },
        ...['address', 'bdi', 'bdo', 'data', 'dd', 'dt', 'figcaption', 'legend', 'rp', 'rt', 'ruby', 'tspan'].map((tag) => ({
            code: `<${tag} />`, errors: [{ messageId: 'nativeTag' }],
        })),
        { code: '<svg><text /></svg>', errors: [{ messageId: 'nativeTag' }] },
        { code: '<svg><title /></svg>', errors: [{ messageId: 'nativeTag' }] },
        { code: '<div>Label</div>', errors: [{ messageId: 'rawText' }] },
        { code: '<button>×</button>', errors: [{ messageId: 'rawText' }] },
        { code: '<Button>Label</Button>', errors: [{ messageId: 'rawText' }] },
        { code: '<Button><Icon />Label</Button>', errors: [{ messageId: 'rawText' }] },
        { code: "import { Button as Action } from '@unison-messanger/ui-kit'; const node = <Action>Label</Action>;", errors: [{ messageId: 'rawText' }] },
        { code: "import * as Kit from '@unison-messanger/ui-kit'; const node = <Kit.Button>Label</Kit.Button>;", errors: [{ messageId: 'rawText' }] },
        { code: '<span>{"Label"}</span>', errors: [{ messageId: 'rawText' }] },
        { code: '<>{`Label`}</>', errors: [{ messageId: 'rawText' }] },
        { code: '<div>{42}</div>', errors: [{ messageId: 'rawText' }] },
        { code: '<div>{[content, "Label", [42]]}</div>', errors: [{ messageId: 'rawText' }, { messageId: 'rawText' }] },
        { code: '<div>{[...["Label"]]}</div>', errors: [{ messageId: 'rawText' }] },
        { code: '<div>{condition ? "Label" : content}</div>', errors: [{ messageId: 'rawText' }] },
        { code: '<div>{condition ? content : "Label"}</div>', errors: [{ messageId: 'rawText' }] },
        { code: '<div>{condition && "Label"}</div>', errors: [{ messageId: 'rawText' }] },
        { code: '<div>{content || "Fallback"}</div>', errors: [{ messageId: 'rawText' }] },
        { code: '<div>{content ?? "Fallback"}</div>', errors: [{ messageId: 'rawText' }] },
        { code: '<div>{"Label" || content}</div>', errors: [{ messageId: 'rawText' }] },
        { code: '<div>{"Label" ?? content}</div>', errors: [{ messageId: 'rawText' }] },
        { code: '<div>{`Hello ${name}`}</div>', errors: [{ messageId: 'rawText' }] },
        { code: '<div>{`${name}`}</div>', errors: [{ messageId: 'rawText' }] },
        { code: "createElement('p', null, content)", errors: [{ messageId: 'nativeTag' }] },
        { code: "import { createElement as h } from 'react'; h('strong', null, 'Label')", errors: [{ messageId: 'nativeTag' }] },
        { code: "import R from 'react'; R.createElement('output', null, value)", errors: [{ messageId: 'nativeTag' }] },
        { code: "createElement('div', null, 'Label')", errors: [{ messageId: 'rawText' }] },
        { code: "createElement('div', { children: 'Label' })", errors: [{ messageId: 'rawText' }] },
        { code: "createElement('div', { children: [condition && 'Label', content] })", errors: [{ messageId: 'rawText' }] },
        { code: "createElement('div', null, condition ? content : `Hello ${name}`)", errors: [{ messageId: 'rawText' }] },
    ],
});
