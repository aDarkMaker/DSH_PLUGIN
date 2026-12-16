# Typert protocol build facade

`@deepseek-ai/dsh-typert-generator` 0.3.0-rc.3 only recognizes Remote decorators when their declarations belong to a workspace package named `@deepseek-ai/dsh-typert-protocol`.

This private package supplies that workspace identity. Its TypeScript sources and runtime JavaScript are copied from the MIT-licensed `@deepseek-ai/dsh-typert-protocol@0.3.0-rc.3` npm package. Plugins still declare the real package as a peer dependency, so the running DSH supplies the protocol implementation.
