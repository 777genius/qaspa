// GENERATED CODE - DO NOT MODIFY BY HAND
// coverage:ignore-file
// ignore_for_file: type=lint
// ignore_for_file: unused_element, deprecated_member_use, deprecated_member_use_from_same_package, use_function_type_syntax_for_parameters, unnecessary_const, avoid_init_to_null, invalid_override_different_default_values_named, prefer_expression_function_bodies, annotate_overrides, invalid_annotation_target, unnecessary_question_mark

part of 'network_status.dart';

// **************************************************************************
// FreezedGenerator
// **************************************************************************

// dart format off
T _$identity<T>(T value) => value;

/// @nodoc
mixin _$NetworkStatus {

 NetworkId get network; bool get enabled; Amount get balance; Amount get payoutAmount; bool get isSynced; bool get isOperational;
/// Create a copy of NetworkStatus
/// with the given fields replaced by the non-null parameter values.
@JsonKey(includeFromJson: false, includeToJson: false)
@pragma('vm:prefer-inline')
$NetworkStatusCopyWith<NetworkStatus> get copyWith => _$NetworkStatusCopyWithImpl<NetworkStatus>(this as NetworkStatus, _$identity);

  /// Serializes this NetworkStatus to a JSON map.
  Map<String, dynamic> toJson();


@override
bool operator ==(Object other) {
  return identical(this, other) || (other.runtimeType == runtimeType&&other is NetworkStatus&&(identical(other.network, network) || other.network == network)&&(identical(other.enabled, enabled) || other.enabled == enabled)&&(identical(other.balance, balance) || other.balance == balance)&&(identical(other.payoutAmount, payoutAmount) || other.payoutAmount == payoutAmount)&&(identical(other.isSynced, isSynced) || other.isSynced == isSynced)&&(identical(other.isOperational, isOperational) || other.isOperational == isOperational));
}

@JsonKey(includeFromJson: false, includeToJson: false)
@override
int get hashCode => Object.hash(runtimeType,network,enabled,balance,payoutAmount,isSynced,isOperational);

@override
String toString() {
  return 'NetworkStatus(network: $network, enabled: $enabled, balance: $balance, payoutAmount: $payoutAmount, isSynced: $isSynced, isOperational: $isOperational)';
}


}

/// @nodoc
abstract mixin class $NetworkStatusCopyWith<$Res>  {
  factory $NetworkStatusCopyWith(NetworkStatus value, $Res Function(NetworkStatus) _then) = _$NetworkStatusCopyWithImpl;
@useResult
$Res call({
 NetworkId network, bool enabled, Amount balance, Amount payoutAmount, bool isSynced, bool isOperational
});




}
/// @nodoc
class _$NetworkStatusCopyWithImpl<$Res>
    implements $NetworkStatusCopyWith<$Res> {
  _$NetworkStatusCopyWithImpl(this._self, this._then);

  final NetworkStatus _self;
  final $Res Function(NetworkStatus) _then;

/// Create a copy of NetworkStatus
/// with the given fields replaced by the non-null parameter values.
@pragma('vm:prefer-inline') @override $Res call({Object? network = null,Object? enabled = null,Object? balance = null,Object? payoutAmount = null,Object? isSynced = null,Object? isOperational = null,}) {
  return _then(_self.copyWith(
network: null == network ? _self.network : network // ignore: cast_nullable_to_non_nullable
as NetworkId,enabled: null == enabled ? _self.enabled : enabled // ignore: cast_nullable_to_non_nullable
as bool,balance: null == balance ? _self.balance : balance // ignore: cast_nullable_to_non_nullable
as Amount,payoutAmount: null == payoutAmount ? _self.payoutAmount : payoutAmount // ignore: cast_nullable_to_non_nullable
as Amount,isSynced: null == isSynced ? _self.isSynced : isSynced // ignore: cast_nullable_to_non_nullable
as bool,isOperational: null == isOperational ? _self.isOperational : isOperational // ignore: cast_nullable_to_non_nullable
as bool,
  ));
}

}


/// Adds pattern-matching-related methods to [NetworkStatus].
extension NetworkStatusPatterns on NetworkStatus {
/// A variant of `map` that fallback to returning `orElse`.
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case final Subclass value:
///     return ...;
///   case _:
///     return orElse();
/// }
/// ```

@optionalTypeArgs TResult maybeMap<TResult extends Object?>(TResult Function( _NetworkStatus value)?  $default,{required TResult orElse(),}){
final _that = this;
switch (_that) {
case _NetworkStatus() when $default != null:
return $default(_that);case _:
  return orElse();

}
}
/// A `switch`-like method, using callbacks.
///
/// Callbacks receives the raw object, upcasted.
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case final Subclass value:
///     return ...;
///   case final Subclass2 value:
///     return ...;
/// }
/// ```

@optionalTypeArgs TResult map<TResult extends Object?>(TResult Function( _NetworkStatus value)  $default,){
final _that = this;
switch (_that) {
case _NetworkStatus():
return $default(_that);}
}
/// A variant of `map` that fallback to returning `null`.
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case final Subclass value:
///     return ...;
///   case _:
///     return null;
/// }
/// ```

@optionalTypeArgs TResult? mapOrNull<TResult extends Object?>(TResult? Function( _NetworkStatus value)?  $default,){
final _that = this;
switch (_that) {
case _NetworkStatus() when $default != null:
return $default(_that);case _:
  return null;

}
}
/// A variant of `when` that fallback to an `orElse` callback.
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case Subclass(:final field):
///     return ...;
///   case _:
///     return orElse();
/// }
/// ```

@optionalTypeArgs TResult maybeWhen<TResult extends Object?>(TResult Function( NetworkId network,  bool enabled,  Amount balance,  Amount payoutAmount,  bool isSynced,  bool isOperational)?  $default,{required TResult orElse(),}) {final _that = this;
switch (_that) {
case _NetworkStatus() when $default != null:
return $default(_that.network,_that.enabled,_that.balance,_that.payoutAmount,_that.isSynced,_that.isOperational);case _:
  return orElse();

}
}
/// A `switch`-like method, using callbacks.
///
/// As opposed to `map`, this offers destructuring.
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case Subclass(:final field):
///     return ...;
///   case Subclass2(:final field2):
///     return ...;
/// }
/// ```

@optionalTypeArgs TResult when<TResult extends Object?>(TResult Function( NetworkId network,  bool enabled,  Amount balance,  Amount payoutAmount,  bool isSynced,  bool isOperational)  $default,) {final _that = this;
switch (_that) {
case _NetworkStatus():
return $default(_that.network,_that.enabled,_that.balance,_that.payoutAmount,_that.isSynced,_that.isOperational);}
}
/// A variant of `when` that fallback to returning `null`
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case Subclass(:final field):
///     return ...;
///   case _:
///     return null;
/// }
/// ```

@optionalTypeArgs TResult? whenOrNull<TResult extends Object?>(TResult? Function( NetworkId network,  bool enabled,  Amount balance,  Amount payoutAmount,  bool isSynced,  bool isOperational)?  $default,) {final _that = this;
switch (_that) {
case _NetworkStatus() when $default != null:
return $default(_that.network,_that.enabled,_that.balance,_that.payoutAmount,_that.isSynced,_that.isOperational);case _:
  return null;

}
}

}

/// @nodoc

@JsonSerializable(converters: [NetworkIdConverter(), AmountConverter()])
class _NetworkStatus extends NetworkStatus {
  const _NetworkStatus({required this.network, required this.enabled, required this.balance, required this.payoutAmount, required this.isSynced, required this.isOperational}): super._();
  factory _NetworkStatus.fromJson(Map<String, dynamic> json) => _$NetworkStatusFromJson(json);

@override final  NetworkId network;
@override final  bool enabled;
@override final  Amount balance;
@override final  Amount payoutAmount;
@override final  bool isSynced;
@override final  bool isOperational;

/// Create a copy of NetworkStatus
/// with the given fields replaced by the non-null parameter values.
@override @JsonKey(includeFromJson: false, includeToJson: false)
@pragma('vm:prefer-inline')
_$NetworkStatusCopyWith<_NetworkStatus> get copyWith => __$NetworkStatusCopyWithImpl<_NetworkStatus>(this, _$identity);

@override
Map<String, dynamic> toJson() {
  return _$NetworkStatusToJson(this, );
}

@override
bool operator ==(Object other) {
  return identical(this, other) || (other.runtimeType == runtimeType&&other is _NetworkStatus&&(identical(other.network, network) || other.network == network)&&(identical(other.enabled, enabled) || other.enabled == enabled)&&(identical(other.balance, balance) || other.balance == balance)&&(identical(other.payoutAmount, payoutAmount) || other.payoutAmount == payoutAmount)&&(identical(other.isSynced, isSynced) || other.isSynced == isSynced)&&(identical(other.isOperational, isOperational) || other.isOperational == isOperational));
}

@JsonKey(includeFromJson: false, includeToJson: false)
@override
int get hashCode => Object.hash(runtimeType,network,enabled,balance,payoutAmount,isSynced,isOperational);

@override
String toString() {
  return 'NetworkStatus(network: $network, enabled: $enabled, balance: $balance, payoutAmount: $payoutAmount, isSynced: $isSynced, isOperational: $isOperational)';
}


}

/// @nodoc
abstract mixin class _$NetworkStatusCopyWith<$Res> implements $NetworkStatusCopyWith<$Res> {
  factory _$NetworkStatusCopyWith(_NetworkStatus value, $Res Function(_NetworkStatus) _then) = __$NetworkStatusCopyWithImpl;
@override @useResult
$Res call({
 NetworkId network, bool enabled, Amount balance, Amount payoutAmount, bool isSynced, bool isOperational
});




}
/// @nodoc
class __$NetworkStatusCopyWithImpl<$Res>
    implements _$NetworkStatusCopyWith<$Res> {
  __$NetworkStatusCopyWithImpl(this._self, this._then);

  final _NetworkStatus _self;
  final $Res Function(_NetworkStatus) _then;

/// Create a copy of NetworkStatus
/// with the given fields replaced by the non-null parameter values.
@override @pragma('vm:prefer-inline') $Res call({Object? network = null,Object? enabled = null,Object? balance = null,Object? payoutAmount = null,Object? isSynced = null,Object? isOperational = null,}) {
  return _then(_NetworkStatus(
network: null == network ? _self.network : network // ignore: cast_nullable_to_non_nullable
as NetworkId,enabled: null == enabled ? _self.enabled : enabled // ignore: cast_nullable_to_non_nullable
as bool,balance: null == balance ? _self.balance : balance // ignore: cast_nullable_to_non_nullable
as Amount,payoutAmount: null == payoutAmount ? _self.payoutAmount : payoutAmount // ignore: cast_nullable_to_non_nullable
as Amount,isSynced: null == isSynced ? _self.isSynced : isSynced // ignore: cast_nullable_to_non_nullable
as bool,isOperational: null == isOperational ? _self.isOperational : isOperational // ignore: cast_nullable_to_non_nullable
as bool,
  ));
}


}

// dart format on
