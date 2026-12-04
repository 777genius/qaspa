import 'package:design_system/design_system.dart';
import 'package:faucet_domain/faucet_domain.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

/// Specialized text field for wallet address input.
class AddressInputField extends StatefulWidget {
  const AddressInputField({
    super.key,
    required this.network,
    required this.onAddressChanged,
    this.initialAddress,
    this.enabled = true,
  });

  final NetworkId network;
  final ValueChanged<WalletAddress?> onAddressChanged;
  final String? initialAddress;
  final bool enabled;

  @override
  State<AddressInputField> createState() => _AddressInputFieldState();
}

class _AddressInputFieldState extends State<AddressInputField> {
  late TextEditingController _controller;
  String? _errorText;
  bool _isValid = false;

  @override
  void initState() {
    super.initState();
    _controller = TextEditingController(text: widget.initialAddress);
    _validateAddress(_controller.text);
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  void _validateAddress(String value) {
    if (value.isEmpty) {
      setState(() {
        _errorText = null;
        _isValid = false;
      });
      widget.onAddressChanged(null);
      return;
    }

    try {
      final address = WalletAddress.fromString(value);

      if (!address.isCompatibleWith(widget.network)) {
        setState(() {
          _errorText = 'Address is for ${address.network.displayName}, '
              'expected ${widget.network.displayName}';
          _isValid = false;
        });
        widget.onAddressChanged(null);
        return;
      }

      setState(() {
        _errorText = null;
        _isValid = true;
      });
      widget.onAddressChanged(address);
    } on FormatException catch (e) {
      setState(() {
        _errorText = e.message;
        _isValid = false;
      });
      widget.onAddressChanged(null);
    }
  }

  Future<void> _pasteFromClipboard() async {
    final data = await Clipboard.getData(Clipboard.kTextPlain);
    if (data?.text != null) {
      _controller.text = data!.text!.trim();
      _validateAddress(_controller.text);
    }
  }

  @override
  Widget build(BuildContext context) {
    final textTheme = Theme.of(context).textTheme;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'Wallet Address',
          style: textTheme.labelLarge,
        ),
        const SizedBox(height: AppSpacing.xxs),
        AppTextField(
          controller: _controller,
          enabled: widget.enabled,
          hint: '${widget.network.prefix}:qz...',
          errorText: _errorText,
          suffixIcon: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              if (_isValid)
                const Icon(Icons.check_circle, color: AppColors.success, size: 20),
              IconButton(
                icon: const Icon(Icons.paste, size: 20),
                onPressed: widget.enabled ? _pasteFromClipboard : null,
                tooltip: 'Paste from clipboard',
              ),
            ],
          ),
          onChanged: _validateAddress,
        ),
        const SizedBox(height: AppSpacing.xxs),
        Text(
          'Enter your ${widget.network.displayName} address to receive tokens',
          style: textTheme.bodySmall?.copyWith(
            color: AppColors.onSurfaceVariantLight,
          ),
        ),
      ],
    );
  }
}
