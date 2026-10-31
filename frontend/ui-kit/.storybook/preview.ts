import type { Preview } from '@storybook/react-vite';
import '../src/common/styles/index.css';
import './preview.css';

const preview: Preview = {
    tags: ['autodocs'],
    parameters: {
        layout: 'padded',
        controls: {
            matchers: {
                color: /(background|color)$/i,
                date: /Date$/i,
            },
        },
        options: {
            storySort: {
                order: ['Actions', 'Forms', 'Navigation', 'Identity', 'Feedback', 'Media', 'Chat', 'Layout'],
            },
        },
    },
};

export default preview;
