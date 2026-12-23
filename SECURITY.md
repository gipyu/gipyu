# Security

## Report privately

Use [Report a vulnerability](https://github.com/gipyu/gipyu/security/advisories/new) to send the maintainers a private report. If the form is unavailable, request a private reporting channel without posting technical details publicly. Avoid public issues and pull requests for unpublished vulnerabilities.

Include the affected revision, operating system, component, expected behavior, observed impact and minimal reproduction using synthetic data. Omit passwords, keys, model files, private prompts, documents, absolute paths and unedited logs.

## Local trust boundary

- Run the companion on a trusted computer. It listens only on IPv4 loopback and has no authentication. Other local processes can submit prompts, use the GPU and request shutdown. Keep the service off tunnels and public network interfaces.
- Use trusted GGUF files and an up-to-date GPU-enabled build of llama.cpp. Check the upstream model terms and verify all generated code before use.
- Reports and shell history can include inputs, output text and model names. Keep them out of shared repositories and screenshots. Browser documents and API requests should use synthetic examples in bug reports.
- The image CLI writes to a new directory. Check the generated HTML and image contents before sharing the output.

Review the [architecture](docs/architecture.md) and [local API](docs/api.md) before integrating the companion.
